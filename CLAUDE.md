# command-center — Claude Code entry point

The repository's instructions are tool-neutral and live in `AGENTS.md` (ADR 0023); `context.md` is
the intent. Both are imported here.

@AGENTS.md
@context.md

## Claude Code specifics
- `.claude/agents/`, `.claude/skills/`, `.claude/rules/`, `.claude/settings.json` and
  `.claude/README.md` are generated from `factory/` (and `.agents/skills/`) by
  `node factory/sync.mjs`. Never edit them; edit the source and re-run it.
- The hooks in `.claude/settings.json` and the agents' frontmatter run the guard scripts in
  `factory/guards/`.
- `.claude/settings.local.json` and `.claude/worktrees/` are personal and git-ignored.
