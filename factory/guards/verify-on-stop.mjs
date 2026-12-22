// End-of-turn check (`verify-on-stop: true`): translation of the workshop's agentStop `dotnet test` hook.
// Runs only when api/ has uncommitted changes. On failure it sends the agent back to work;
// `stop_hook_active` (Antigravity: `continuationActive`) prevents an endless loop.
//
// It verifies the checkout the session works in: the git top level of the hook input's `cwd`
// (a worktree under .claude/worktrees/ is its own checkout), not $CLAUDE_PROJECT_DIR, which is
// the main checkout. Vitest runs with `--run`; without it, it stays in watch mode and never exits.
//
// Each run is remembered: a fingerprint of the checked state (HEAD and the uncommitted and
// untracked content in api/) and the outcome, kept in the worktree's git folder. The same
// fingerprint as last time is not checked again. The checks share one time budget below the
// hook's 180 seconds. `VERIFY_ON_STOP_NPM` replaces the `npm` command (selftest only).
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { keepWorking, readInput } from "./lib.mjs";

const BUDGET_MS = 150_000;
const NPM = process.env.VERIFY_ON_STOP_NPM || "npm";
const MOCKER_ERROR = "getMockerRegistry(...).getById is not a function";

const input = await readInput();
if (input.stopActive) process.exit(0);

const start = input.cwd || process.cwd();
let root;
try {
  root = execSync("git rev-parse --show-toplevel", { cwd: start, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch {
  process.exit(0); // not a git checkout or git missing: nothing to verify
}
const sh = (c, timeout) => execSync(c, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout });
const shOr = (c, fallback) => {
  try {
    return sh(c, 10_000).trim();
  } catch {
    return fallback;
  }
};

let changed = "";
try {
  changed = sh("git status --porcelain=v1 -uall -- api", 60_000);
} catch {
  process.exit(0);
}
const lines = changed.split("\n").filter(Boolean);
if (!lines.length) process.exit(0);

// Fingerprint: everything the checks depend on. Untracked files are hashed by content.
const hash = createHash("sha256");
hash.update(`head:${shOr("git rev-parse HEAD", "no-head")}\n`);
hash.update(`diff:${shOr("git diff HEAD -- api", "")}\n`);
for (const line of lines) {
  hash.update(`status:${line}\n`);
  if (line.startsWith("??")) {
    const file = join(root, line.slice(3).trim());
    if (existsSync(file)) hash.update(readFileSync(file));
  }
}
const fingerprint = hash.digest("hex");

const statePath = join(root, shOr("git rev-parse --git-path verify-on-stop.json", ".git/verify-on-stop.json"));
const remember = (outcome, detail) => {
  try {
    writeFileSync(statePath, JSON.stringify({ fingerprint, outcome, detail, at: new Date().toISOString() }, null, 2));
  } catch {
    // the git folder is not writable: the next stop checks again, which is the safe direction
  }
};
let last = null;
try {
  last = JSON.parse(readFileSync(statePath, "utf8"));
} catch {
  last = null;
}
if (last?.fingerprint === fingerprint) process.exit(0); // nothing changed since the last check

let pkg;
try {
  pkg = JSON.parse(readFileSync(join(root, "api", "package.json"), "utf8"));
} catch {
  process.exit(0); // no api package: nothing to run
}
const checks = [];
if (pkg.scripts?.typecheck) checks.push(["typecheck (api)", `${NPM} run -s typecheck -w api`]);
if (pkg.scripts?.test) {
  const trap = foreignMocker(root);
  if (trap) {
    // Hooks are walls, not warnings: block this stop once (stop_hook_active lets the next one
    // through) so the agent must state in its report that the tests are unverified.
    remember("not-verified", "nested worktree");
    keepWorking(
      `Verification blocked — api tests NOT run in ${root}. This checkout sits inside another ` +
        `checkout, and \`@vitest/mocker\` resolves from the outer one (${trap}), so inside workerd ` +
        `every test would fail with "${MOCKER_ERROR}". That is the environment, not the code: do not ` +
        `change code to fix it. Either run the tests in a checkout outside the repository ` +
        `(\`git worktree add --detach <path outside the repo> HEAD\`, then \`npm ci\` and ` +
        `\`npm test -w api -- --run\` there) and quote the summary line, or say plainly in your ` +
        `report that the api tests are unverified and why.`,
    );
  }
  checks.push(["tests (api)", `${NPM} test -s -w api -- --run`]);
}

const deadline = Date.now() + BUDGET_MS;
for (const [name, cmd] of checks) {
  const left = deadline - Date.now();
  if (left < 1_000) {
    remember("not-verified", "out of time");
    process.stderr.write(`Not verified: out of time before ${name} (\`${cmd}\`). Say so in your report.\n`);
    process.exit(0);
  }
  try {
    sh(cmd, left);
  } catch (e) {
    if (e.signal === "SIGTERM" || e.code === "ETIMEDOUT") {
      remember("not-verified", "out of time");
      process.stderr.write(`Not verified: out of time in ${name} (\`${cmd}\`). Say so in your report.\n`);
      process.exit(0);
    }
    const raw = `${e.stdout ?? ""}\n${e.stderr ?? ""}`;
    let out = raw.trim().split("\n").slice(-40).join("\n");
    if (raw.includes(MOCKER_ERROR)) {
      out +=
        `\n\nNote: "${MOCKER_ERROR}" means @vitest/mocker resolved from another checkout's ` +
        `node_modules (a worktree nested inside the repository). It is the environment, not the code.`;
    }
    remember("failed", name);
    keepWorking(`Verification failed in ${root} — ${name} (\`${cmd}\`). Fix it before finishing, or report the failure verbatim:\n${out}`);
  }
}
remember("passed", "");
process.exit(0);

// Walks up from api/ the way Node resolves a bare `@vitest/mocker` import. Returns the package
// path when the first match lies outside `root` (the nested-worktree trap), otherwise null.
function foreignMocker(root) {
  let dir = join(root, "api");
  for (;;) {
    const pkg = join(dir, "node_modules", "@vitest", "mocker", "package.json");
    if (existsSync(pkg)) {
      const rel = relative(root, pkg);
      return rel.startsWith("..") || isAbsolute(rel) ? pkg : null;
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
