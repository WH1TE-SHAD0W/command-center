import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const apiRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Every file below `dir` (relative to the repo root), skipping node_modules and fixtures. */
function walk(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(`${repoRoot}${dir}`, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (e.name === "node_modules" || e.name === "fixtures") return [];
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

/** Path → content for the given files, read here because the test files have no Node types. */
function read(files: string[]): Record<string, string> {
  return Object.fromEntries(files.map((f) => [f, readFileSync(`${repoRoot}${f}`, "utf8")]));
}

// ADR 0015: the spec traceability test checks docs/specs/ against the requirement IDs in tests.
const specFiles = walk("docs/specs").filter((f) => f.endsWith(".md") && !f.endsWith("/README.md"));
const testFiles = ["api/test", "api/src", "web/test", "web/src"]
  .flatMap(walk)
  .filter((f) => f.endsWith(".test.ts"));

// docs/specs/factory.md: the factory conformance test reads these files and the factory's tree: the
// source (factory/, .agents/skills/) and the configs generated from it (ADR 0023).
const claudeTree = [
  ...walk(".claude"),
  ...walk("factory"),
  ...walk(".agents"),
  ...walk(".opencode"),
  ...walk("docs/guide"),
].filter(
  (f) => !f.startsWith(".claude/worktrees/") && !f.endsWith("settings.local.json"),
);
// FAC-014: the folders whose files the factory files may cite.
const repoTree = [...walk("docs"), ...walk("context")];
const factoryFiles = [
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
  "docs/specs/factory.md",
  "ops/hermes-kanban/skills/command-center-worker/SKILL.md",
  ...claudeTree.filter((f) => /\.(md|json|mjs)$/.test(f)),
];

// FAC-008 AC2: the generated tool configs match their source.
const syncRun = spawnSync(process.execPath, [`${repoRoot}factory/sync.mjs`, "--check"], { encoding: "utf8" });
const sync = { status: syncRun.status, output: `${syncRun.stdout}${syncRun.stderr}` };

// FAC-016: run the bypass hook on sample tool calls, and collect the files that could switch it on.
const dev = '"ENVIRONMENT": "development"';
const samples: [name: string, expected: boolean, input: Record<string, string>][] = [
  ["edit wrangler config", true, { file_path: "api/wrangler.jsonc", new_string: `"vars": { ${dev} }` }],
  ["write a workflow", true, { file_path: ".github/workflows/x.yml", content: "ENVIRONMENT: development" }],
  ["deploy with the variable", true, { command: "npx wrangler deploy --var ENVIRONMENT:development" }],
  ["set it as a secret", true, { command: "npx wrangler secret put ENVIRONMENT" }],
  ["shell edit of the config", true, { command: `echo '${dev}' >> api/wrangler.jsonc` }],
  ["print the secrets file", true, { command: "cat api/.dev.vars" }],
  ["stage the secrets file", true, { command: "git add -f api/.dev.vars" }],
  ["read it in PowerShell", true, { command: "Get-Content api\\.dev.vars" }],
  ["create the local file", false, { command: "echo ENVIRONMENT=development > api/.dev.vars" }],
  ["write the local file", false, { file_path: "api/.dev.vars", content: "ENVIRONMENT=development" }],
  ["set it in a test", false, { file_path: "api/test/x.test.ts", content: `{ ${dev} }` }],
  ["compare it in code", false, { file_path: "api/src/x.ts", content: 'env.ENVIRONMENT === "development"' }],
  ["commit about it", false, { command: 'git commit -m "ignore .dev.vars"' }],
];
const hook = samples.map(([name, expected, tool_input]) => {
  const run = spawnSync(process.execPath, [`${repoRoot}factory/guards/dev-bypass-guard.mjs`], {
    input: JSON.stringify({ tool_input }),
    encoding: "utf8",
  });
  // The guards' contract (ADR 0023): exit 0 allows, exit 2 blocks with the reason on stderr.
  if (run.status !== 0 && run.status !== 2) throw new Error(`dev-bypass-guard failed on "${name}": ${run.stderr}`);
  return { name, expected, blocked: run.status === 2 };
});
const tracked = execFileSync("git", ["ls-files"], { cwd: repoRoot, encoding: "utf8" }).split("\n");
const bypass = {
  hook,
  settings: readFileSync(`${repoRoot}.claude/settings.json`, "utf8"),
  gitignore: readFileSync(`${repoRoot}.gitignore`, "utf8"),
  trackedDevVars: tracked.filter((f) => /(^|\/)\.dev\.vars$/.test(f)),
  configs: read(
    tracked.filter((f) => /(^|\/)(wrangler\.(jsonc|json|toml)|package\.json|\.dev\.vars\.example)$|^\.github\//.test(f)),
  ),
};

export default defineConfig({
  test: {
    name: "architecture",
    root: apiRoot,
    environment: "node",
    include: ["test/architecture/**/*.test.ts"],
    provide: {
      apiRoot,
      specFiles: read(specFiles),
      testFiles: read(testFiles),
      factoryFiles: read(factoryFiles),
      claudeTree,
      repoTree,
      bypass,
      sync,
    },
  },
});
