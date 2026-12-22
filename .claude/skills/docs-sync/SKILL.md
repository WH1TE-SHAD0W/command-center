---
name: docs-sync
description: "Public docs and ADR checklist (FAC-005). Load when a change sets a requirement to implemented, alters what the owner or Hermes can use, changes scripts, architecture or schema, or makes a constraining decision."
---

# Docs Sync — public docs & ADR checklist

## Public docs (FAC-005), in the same PR
| When the PR | Update |
|---|---|
| sets a requirement to `implemented` | its line in **What it can do** in `README.md` (ID + title under its module) |
| changes what the owner can use in the browser, or what Hermes can do through MCP | the module's page in `docs/guide/` (create it on the first user-facing requirement) and `docs/guide/README.md` |
| changes how to install, run, test or deploy | `docs/guide/quick-start.md` |

Never edit `docs/roadmap.md` in a feature PR: the documenter updates it after the merge, in one PR
per batch (FAC-005 AC4, ADR 0021).

## Internal docs to keep in sync
- Route, MCP tool, event, listener or module added or changed → `docs/architecture.md`
- Schema or migration → `docs/data-model.md`
- Scripts, env vars, Wrangler config, CI or setup → `docs/development.md`
- Labels, templates, process → `docs/workflow.md`

## ADRs
If a change locks in a constraint future contributors must not casually undo, load the `adr` skill
and write an ADR under `docs/adr/`, including a **Verification** section with the exact test
summary line.

Every non-obvious constraint cites its source (issue, requirement ID, `context.md`, or `AGENTS.md`).
Synthetic examples only: the repository is public.
