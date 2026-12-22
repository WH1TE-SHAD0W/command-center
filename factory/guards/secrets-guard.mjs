// Shell and edit guard for every agent (ADR 0023). Secrets live in git-ignored files on the
// machine (`.dev.vars`, `.env`) or as Wrangler secrets, never in the repository, which is public.
// A `.env` file's contents must never be printed, copied, sent or staged (`.dev.vars` is covered
// by dev-bypass-guard.mjs), and a real-looking secret must never be written into another file.
import { readInput, deny, segments } from "./lib.mjs";

// Any .env file except the committed template.
const SECRETS_FILE = /(^|[\s"'\\/=])\.env(\.(?!example\b)[\w.-]+)?(?=$|[\s"'])/i;
// Commands that print, copy, send or stage a file. Creating or editing it stays allowed.
const LEAKS = /^(?:\S+=\S+\s+)*(cat|type|gc|get-content|head|tail|less|more|grep|rg|select-string|sls|sed|awk|cp|copy|copy-item|mv|move|move-item|curl|wget|scp|base64|xxd|od|strings|printenv|git\s+(-C\s+\S+\s+)?(add|show|diff|stash))\b/i;
// Values that look like real secrets.
const SECRET_VALUE = [
  /\b(ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}/, // GitHub token
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bsk-ant-[A-Za-z0-9_-]{20,}/, // Anthropic API key
  /\b[0-9a-f]{32}\.access\b/, // Cloudflare Access service-token client id
  /\bCF-Access-Client-Secret\b\s*[:=]\s*["']?[0-9a-f]{40,}/i, // Access service-token secret
];
// Where a secret may be written: the git-ignored files that hold them.
const SECRET_HOME = /(^|\/)(\.env(\.[\w.-]+)?|\.dev\.vars)$/i;

const why = (what) =>
  `Blocked by repository policy (secrets, ADR 0023): ${what}. ` +
  "Secrets live only in git-ignored .dev.vars/.env files or as Wrangler secrets. Stop and tell the human what you need.";

const input = await readInput();

if (input.path) {
  const path = input.path.replace(/\\/g, "/");
  const home = SECRET_HOME.test(path) && !/\.example$/i.test(path);
  if (!home && SECRET_VALUE.some((re) => re.test(input.text))) {
    deny(why(`a real-looking secret must not be written into ${input.path}; put a placeholder in the .example file`));
  }
}

if (input.command) {
  for (const segment of segments(input.command)) {
    if (SECRETS_FILE.test(segment) && LEAKS.test(segment)) {
      deny(why("the contents of a .env file must not be printed, copied, sent or staged"));
    }
  }
}
process.exit(0);
