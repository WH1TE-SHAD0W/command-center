# factory/: the factory, written once for every coding tool

The source of the software factory (ADR 0023): the agents, path rules and guards that deliver
issues. The skills' source is `.agents/skills/`, the Agent Skills folder that OpenCode, Codex and
Antigravity read as it is. The full description is `docs/specs/factory.md`; the rules every agent
follows are in `/AGENTS.md`.

**Edit here (or in `.agents/skills/`), then run `node factory/sync.mjs`.** It writes each tool's
config; never edit those by hand. `node factory/sync.mjs --check` fails on drift, and the
architecture test (`npm test -w api -- --run --project architecture`) runs it (FAC-008).

## Layout

```
AGENTS.md                 the instructions for every tool (CLAUDE.md only imports it)
factory/
  agents/*.md             the roles, with tool-neutral frontmatter (below)
  rules/*.md              path-scoped instructions (`paths:`)
  guards/*.mjs            the guard scripts, and selftest.mjs
  sync.mjs                the generator
.agents/skills/<id>/      Agent Skills (source, read natively by OpenCode, Codex, Antigravity)
generated:
  .claude/                  agents (with hooks), skills, rules, settings.json           Claude Code
  .opencode/ opencode.json  agents, commands, permission rules                          OpenCode
  .agents/agents/ rules/ agent-hooks/ hooks.json   agents, rules, hooks                 Antigravity
ops/hermes-kanban/        the Hermes workers (ADR 0012); their skill reads factory/agents/ directly
```

`.claude/settings.local.json` and `.claude/worktrees/` stay personal and git-ignored.

## Agent frontmatter

| Field | Meaning | Claude Code | OpenCode | Antigravity |
|---|---|---|---|---|
| `tools` | `read`, `write`, `edit`, `shell`, `web`, `skills` | tool list | permission rules (`edit`, `shell`, `webfetch`, `skill` denied when absent) | `tools:` allowlist (`read_file`, `write_file`, `edit_file`, `run_command`, `search_web`) |
| `delegates` | agents it may start; it has no other tools | `Agent(...)` | `mode: primary`, `subagent` rules | `invoke_subagent` and a line in the prompt naming them |
| `skills` | skills to load first | `skills:` | a line in the prompt | `skills:` paths |
| `shell` | guard mode: `gh-readonly`, `readonly`, `docs-writer`, `pr-writer`, `pr-review` | `bash-guard.mjs <mode>` hook | shell permission rules | `bash-guard.mjs <mode>` in the agent's hooks file |
| `edit-guard` | `temp-only` (write only under the OS temp folder) | `tmp-write-guard` hook | edit permission rules | the same guard in the agent's hooks file |
| `verify-on-stop` | typecheck and test `api/` before finishing | Stop hook | an instruction in the prompt | Stop hook (`decision: continue`) |
| `model` | `inherit` or `fast` | `inherit` / `sonnet` | the session's model | `inherit` / `flash` |

## Enforcement per tool

| Limit | Claude Code | Antigravity | OpenCode | Other tools (Codex, Hermes workers) |
|---|---|---|---|---|
| Destructive commands, deploys, remote D1 | guard scripts + permission denies | guard scripts (fail open) | permission rules | `AGENTS.md` text |
| Local login bypass (FAC-016) | guard script | guard script (fail open) | permission rules (commands only) | `AGENTS.md` text + CI |
| `.env` / `.dev.vars` contents | guard scripts + permission denies | guard scripts (fail open) | permission rules | `AGENTS.md` text |
| One `Co-Authored-By:` commit trailer | guard script on the message | guard script on the message (fail open) | not expressible | `implement` skill text |
| Per-agent shell and GitHub limits | guard scripts, per command segment | guard scripts, per command segment (fail open) | permission rules over the whole command | `AGENTS.md` text |
| Temp-only writes | guard scripts | guard scripts (fail open) | permission rules | `AGENTS.md` text |
| No real secret written into a file | guard script on content | guard script on content (fail open) | not expressible | review |
| Typecheck and tests before finishing | Stop hook | Stop hook | prompt instruction | `AGENTS.md` §4 |

"Fail open": Antigravity ignores a workspace hook that crashes or times out instead of blocking the
call. A guard that runs gives the same answer as in Claude Code.

The guard scripts are the reference. `node factory/guards/selftest.mjs` runs the same cases through
them in Claude Code's and the neutral input shapes, through the generated Antigravity hook files,
and through the generated OpenCode rules. Add a case there with every guard change.

## Typical flow (any tool)

0. New behaviour: `spec-writer` drafts the requirements in `docs/specs/`, and you merge the spec PR.
1. `/ticket add a search box to the menu page`: issue-manager drafts, you approve, the issue is filed.
2. `/build-feature 12`: gather, developer, tester, documenter, reviewer, PR, PR check, report. Or run
   `feature-builder` as the main agent (Claude Code: `claude --agent feature-builder`; OpenCode and
   Antigravity: pick it as the agent) and give it the issue number.
3. `/git-commit 12`, then `/git-pr-summary 12`: a PR with `Closes #12` and a **Lessons** section.
4. When a roadmap wave closes: `/retro <wave>` files the lessons, you approve them, and the steward
   opens fix PRs.

## Origin

Translated from the Copilot structure of the *AI Agent Engineering Workshop* for this repository,
carried over to the `tournaments` repository, made tool-neutral there, and brought back here on
2026-12-22 (ADR 0023). The `tournaments` CI scripts (`factory/scripts/` there) were not brought back.
