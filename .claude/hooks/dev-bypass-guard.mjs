// PreToolUse gate for Edit, Write, Bash and PowerShell (FAC-016). The local login bypass is switched on
// by ENVIRONMENT=development in a git-ignored `.dev.vars` (ADR 0003). That switch must never reach a
// committed config file or a deployed worker, and the file's contents must never leave the machine.
// CI repeats the committed-file checks, because Hermes workers and people do not run this hook.
import { readInput, deny, segments } from "./lib.mjs";

const SWITCH = /\bENVIRONMENT\b\\?["']?\s*[:=]\s*\\?["']?development/i;
// Files that configure a deploy or are copied as a template.
const CONFIG = /(^|[\\/])(wrangler\.(jsonc|json|toml)|package\.json|\.dev\.vars\.example)$|(^|[\\/])\.github[\\/]/i;
const CONFIG_IN_COMMAND = /wrangler\.(jsonc|json|toml)|package\.json|\.dev\.vars\.example|\.github[\\/]/i;
const SECRETS_FILE = /\.dev\.vars(?!\.example)/i;
// Commands that print, copy, send or stage a file. Creating or editing the file stays allowed.
const LEAKS = /^(?:\S+=\S+\s+)*(cat|type|gc|get-content|head|tail|less|more|grep|rg|select-string|sls|sed|awk|cp|copy|copy-item|mv|move|move-item|curl|wget|scp|base64|xxd|od|strings|git\s+(-C\s+\S+\s+)?(add|show|diff|stash))\b/i;

const why = (what) =>
  `Blocked by repository policy (FAC-016, the local login bypass): ${what}. ` +
  "The bypass lives only in a git-ignored .dev.vars on this machine. Stop and tell the human what you need.";

const input = await readInput();
const tool = input?.tool_input ?? {};

if (typeof tool.file_path === "string") {
  const text = [tool.content, tool.new_string].filter((t) => typeof t === "string").join("\n");
  if (CONFIG.test(tool.file_path) && SWITCH.test(text)) {
    deny(why("a committed config file must not set ENVIRONMENT to development"));
  }
}

if (typeof tool.command === "string") {
  for (const segment of segments(tool.command)) {
    if (/\bwrangler\b/i.test(segment) && /\b(deploy|versions|secret)\b/i.test(segment) && /\bENVIRONMENT\b/.test(segment)) {
      deny(why("a deployed worker must not receive an ENVIRONMENT variable or secret from an agent"));
    }
    if (SWITCH.test(segment) && CONFIG_IN_COMMAND.test(segment)) {
      deny(why("a committed config file must not set ENVIRONMENT to development"));
    }
    if (SECRETS_FILE.test(segment) && LEAKS.test(segment)) {
      deny(why("the contents of .dev.vars must not be printed, copied, sent or staged"));
    }
  }
}
process.exit(0);
