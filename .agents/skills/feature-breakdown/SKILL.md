---
name: feature-breakdown
description: "Break a feature (an original module ticket, an idea issue or a new request) into a feature epic and its task issues, spec first: put the product questions to the owner, record the answers in a spec PR, then file the tasks citing the requirement IDs, link their dependencies and update the roadmap. Use when asked to break down, split, plan or decompose a feature, module or ticket."
argument-hint: "<issue number or feature name>"
---

# Feature breakdown

How the owner wants a feature turned into work (decided 2026-11-28, while the modules #1, #2, #3,
#5 and #4 were broken down). Follow it step by step. The owner sets the defaults and vetoes by exception (AGENTS.md §1): ask
only what changes the product or the schema, and settle routine gaps at the recommended option.

## Conventions

- **A feature is an epic. A task is an issue.** A feature is a page, a module and a fully working
  data flow. Foundation work that belongs to no module goes in the foundation epic (#56), and
  factory work in the factory epic (#100).
- **Every issue belongs to an epic.** If no epic fits, make a new one.
- **Breaking down an original ticket makes a new epic.** The original is closed as superseded
  (reason "not planned"), with a comment that maps it to the new epic and its tasks.
- **Spec first (ADR 0015).** Behaviour goes into `docs/specs/<module>.md` as numbered requirements
  before any task is filed. A task cites IDs (`Implements: JOB-005`) and holds no requirement.
- **Decisions live where every lane reads them:** a spec, an issue or a repository file. Never only
  in an agent's local memory (#101).
- **No personal data** in any issue, spec or note. Use synthetic examples only; the repository is
  public.

## Steps

1. **Read first.**
   - `context.md` (§5 for the module, §8 for what is still open).
   - The ADRs it names.
   - `docs/specs/` (the module's spec if it exists, plus `platform.md` and any spec it touches).
   - `docs/architecture.md`, `docs/data-model.md`, `docs/roadmap.md`.
   - The original issue with its comments, and the existing epics (`gh issue list --label type:epic`).
2. **Ask the product questions, before anything is written.**
   - Number the questions, and give each one lettered options with your recommendation marked ★.
   - Ask only what changes the product or the design. Low-level names (tables, enum values, routes,
     tool names) don't need a question now; they become **Open:** lines in the spec.
   - Ask the gate question first ("should this exist here at all?"), and don't build detailed
     questions on an assumption the owner hasn't confirmed. If the owner says a question makes no
     sense, explain what it was for in plain words and ask again more simply.
   - When the answers raise new questions, ask follow-ups. Restate how you read the answers,
     including anything they change in `context.md`. That file is the owner's to edit, so flag the
     change, don't make it.
3. **Write the decisions down.** Put the owner's answers into a hand-over note (the shared notes
   folder, if there is one) and have `spec-writer` turn them into a spec PR:
   - a new spec with its own prefix (the prefix is the owner's call);
   - every requirement starting as `accepted`;
   - every unsettled item as an **Open:** line.

   The owner merges it, or tells you to.
4. **Draft the task list** from the merged spec, and show it to the owner before filing. The usual
   shape of a module:
   - kinds and enum files (ADR 0011 rules 4 and 5)
   - schema and first migration (ADRs 0010, 0013; every unsettled schema choice is asked)
   - one service task per behaviour group (create, update and archive, search, …)
   - MCP tools (ADR 0007)
   - HTTP routes (behind the Access check)
   - pages and the dashboard widget, marked **design pending** until UI design issues exist

   Each task names the IDs it implements and its **Depends on**. A piece of core work (events, the
   day, cron) becomes a task in the foundation epic. Work the owner wants later stays a task, marked
   later stage. Work that Hermes is expected to refine is filed as a placeholder.
5. **File, once the owner says yes.** File the epic first, then the tasks.
   - **Titles:** Conventional style (`feat(api): …`, `feat(db): …`, `feat(web): …`, `chore(api): …`).
   - **Labels:** the type, `status:triage` and an `area:*`.
   - **Task body:** the `github-issues` feature format (User story, Implements, Out of scope, Notes).
     Notes hold `Depends on`, `Built by` (ask who builds it) and `Part of #<epic>`.
   - **Epic body:** Goal, Issues (a task list), Out of scope, Notes. Point to the spec for decisions.
   - Write the bodies to scratchpad files with placeholders (`#{{ID}}`). Create in dependency order,
     substitute the numbers, then re-edit any body that still had a forward reference. Dry-run the
     substitution offline first, and check that no `{{` is left.
6. **Link every "Depends on"** as a GitHub "blocked by" link:
   ```bash
   REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
   id=$(gh api repos/$REPO/issues/<blocker> --jq .id)
   gh api -X POST repos/$REPO/issues/<blocked>/dependencies/blocked_by -F issue_id=$id
   ```
   Spot-check a few with `gh api repos/$REPO/issues/<n>/dependencies/blocked_by --jq '.[].number'`.
7. **Close the original** as superseded, with a comment mapping it to the new epic and its tasks. A
   ticket whose work lives elsewhere stays open, labelled `status:blocked`, with a comment saying
   what blocks it.
8. **Update the roadmap** (`docs/roadmap.md`) in a docs PR: the state table, the epics table, the
   graph, the waves and the per-epic tables. Also update the spec's **Epic:** line and the row in
   `docs/specs/README.md`.
9. **Report** the new issue numbers with their dependencies, the spec PR, and anything still waiting
   for the owner.
