# 0023. Make the factory tool-neutral: one source in `factory/`, generated configs per coding tool

- **Status:** Accepted
- **Date:** 2026-12-22
- **Source:** Owner's instruction on 2026-12-22 to import the agents, the Claude Code setup and the
  factory from the `tournaments` repository, which made the same factory tool-neutral on
  2026-12-14. The owner chose the full tool-neutral layout, no CI scripts in this change, and to keep
  ADRs 0019 and 0022 on merging.

## Context
The factory (the agents, skills, path-scoped rules and guard hooks that deliver issues) was written
only in Claude Code's format under `.claude/`, with the repository's rules split between `CLAUDE.md`
and `AGENTS.md`. The factory was copied from here into `tournaments` and has since improved there:
a tool-neutral source, guards that work in more than one tool, a guard selftest, a commit-trailer
guard, a secrets guard, a `builder` agent and the `implement`, `spec-author`, `docs-sync`,
`pr-verify` and `batch-issues` skills. The owner wants the same factory here, so that command-center
can also be worked on from OpenCode, Antigravity and Codex without losing the role split or the
guardrails, and so that the two repositories stay easy to compare.

## Decision
- **One instruction file.** `AGENTS.md` holds every repository rule and the workflow; every tool
  reads it, natively or through an import. `CLAUDE.md` only imports `AGENTS.md` and `context.md` and
  adds Claude Code specifics.
- **One source, in `factory/`:** `agents/*.md` with tool-neutral frontmatter (`tools`, `delegates`,
  `skills`, `shell`, `edit-guard`, `verify-on-stop`, a model tier `inherit` or `fast`), `rules/*.md`
  with `paths:`, and `guards/*.mjs`. The skills' source is `.agents/skills/<id>/SKILL.md`, the Agent
  Skills folder that OpenCode, Codex and Antigravity read as it is.
- **Guards with a neutral contract:** JSON on stdin in Claude Code's, Antigravity's or a plain
  `{ command, path, content }` shape. To block, they exit 2 with the reason on stderr, or print
  Antigravity's `{ "decision": "deny" }` when the input is its shape. Every session runs
  `dev-bypass-guard` (FAC-016), `block-dangerous-commands`, `commit-trailer` and `secrets-guard`;
  agents add `bash-guard <mode>`, `tmp-write-guard` and `verify-on-stop` from their frontmatter.
- **Generated configs, never edited by hand.** `node factory/sync.mjs` writes `.claude/` (agents with
  their hooks, skills, rules, `settings.json` with the permissions), `.opencode/` and `opencode.json`
  (agents, the user-invoked skills as commands, permission rules that mirror the guards), and
  `.agents/agents/`, `.agents/rules/`, `.agents/hooks.json` and `.agents/agent-hooks/` (Antigravity).
  `--check` fails when a generated file is missing, stale or extra; the architecture test runs it.
- **Parity is tested.** `node factory/guards/selftest.mjs` runs the same cases through the guards in
  Claude Code's shape, through the generated Antigravity hook files and through the generated
  OpenCode rules.
- **Kept from command-center:** the merge rules of ADRs 0019 and 0022, the Hermes Kanban workers
  (ADR 0012) and their worker skill, the local login bypass guard (FAC-016), the Wrangler deploy and
  remote-D1 denies, and the existing path rules (`api`, `migrations`, `tests`, `web`).
- **Not imported now:** the `tournaments` CI scripts and workflows (`factory/scripts/`, PR-body,
  requirement-test, roadmap-refresh and issue-status jobs). They are a separate change.

## Consequences
Changing an agent, rule or guard means editing `factory/` (a skill: `.agents/skills/`) and running
the generator; the architecture test rejects a hand edit of a generated file. Adding a tool is a new
target in `sync.mjs`, not a fork of the factory.

Enforcement is not equal in every tool, and the difference is recorded rather than hidden:
- Claude Code runs the guard scripts, which inspect each segment of a command line and the content
  written; a failing hook blocks.
- Antigravity runs the same scripts, but ignores a workspace hook that crashes or times out instead
  of blocking.
- OpenCode's permission rules are globs over the whole command and the file path. They cannot see
  file content (a secret or the bypass switch written into a file is caught only by the guard
  scripts and CI), and a chained command that starts with an allowed prefix can slip past a role
  limit. The hard denies match anywhere in the command.
- Tools without hooks or permission rules (Codex, the Hermes workers) get only the text in
  `AGENTS.md` and the skills. CI and the merge gate stay the last line of defence in every tool.

The end-of-turn check (`verify-on-stop`) is a Stop hook in Claude Code and Antigravity; in OpenCode
it is an instruction in the agent's prompt. The OpenCode and Antigravity targets are as they were
in `tournaments` on 2026-12-22; neither has been run against this repository yet.

The old `.claude/hooks/` folder is gone: its scripts now live in `factory/guards/`.

## Alternatives considered
- **Copy the newer agents and skills into `.claude/` by hand:** quicker, but every later lesson
  would have to be ported twice, and only Claude Code would be covered.
- **Generate only `.claude/` for now:** keeps the generator but delays the other tools; the extra
  targets cost nothing to generate and are tested by the selftest.
- **Keep `.claude/` as the source and translate it for other tools:** every other target would
  parse one vendor's format.
- **Rely on `AGENTS.md` text alone:** the guardrails would become requests, not limits.
