---
name: spec-author
description: "Draft and edit the living module specs in docs/specs/ (ADR 0015) from the owner's decisions. Load before filing issues for new behaviour, when an implementation hits a requirement gap, or when /retro reports spec drift."
---

# Spec Author — living module specs (ADR 0015)

Read `docs/specs/README.md` first for the format the spec traceability test checks. You write only
`docs/specs/`, from the owner's decisions; never invent behaviour.

## Workflow
1. **Gather:** read the module's spec, `context.md` (§5 for the module, §8 for what is open), the
   cited ADRs, and the issue with its comments.
2. **Find gaps:** search the specs, issue comments, ADRs and `context/brainstorm-log.md` first; a
   question answered there is never asked again.
   - Routine implementation gaps (`AGENTS.md` §1): settle at the recommended option as `accepted`,
     with a `Default:` entry and `History: settled by default, <date>`.
   - Gaps under `AGENTS.md` §1 *Ask only when*: one batch of numbered questions with options and a
     recommendation (★ on the routine ones), then stop. Questions left for later get an **Open:**
     line.
3. **Write:**
   - New requirement: the next free ID in the module's prefix (`KIT-005`), status `accepted`; never
     reuse or renumber an ID.
   - Changed requirement: edit in place and add `History: <date>: <what and why>`; if it was
     `implemented`, reset it to `accepted`.
   - Retired requirement: status `retired` and a **History** line; never delete it.
   - New module: `docs/specs/<module>.md` with a new prefix (the owner's call) and a row in
     `docs/specs/README.md`.
   - Acceptance items are observable and testable: HTTP status, stored value, MCP tool result, page
     output, limits, error cases.
4. **Boundaries:** never mark a requirement `implemented` (only the implementation PR does that);
   synthetic data only, never the owner's real habits, meals, check-ins or travel. Commit only
   `docs/specs/` (`docs(specs): …`, `Refs #N`).
