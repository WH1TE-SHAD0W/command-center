# 0021. Keep only the roadmap's status automatic, and let agents write the rest of the public docs

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** Owner's decision on 2026-12-06, in the session that refreshed `docs/roadmap.md`. It
  narrows ADR 0020 and reverts the generated parts of FAC-015 (`docs/specs/factory.md`). FAC-005 and
  FAC-012 item 6 change with it. Issues #178 and #180 are affected and are for the owner to decide.

## Context
ADR 0020 let CI write two generated parts of the public docs through a refresh pull request: the
README's **What it can do** list (FAC-015 AC1) and the roadmap's state view (FAC-015 AC2). That
moved the README list and the roadmap prose away from the agents that had kept them current. Nothing
of it is built yet: the refresh script and its checks are open issues (#178, #179).

The owner now wants the agents to keep the docs as before, and CI to do only the one thing that
must stay mechanical: the status of each issue and what it unblocks.

## Decision
- **CI keeps one thing current: the roadmap's status view** (FAC-015 AC1 to AC3 as rewritten): the
  issue states, the groups and the dependency graph, between markers, produced by a script from the
  GitHub issues.
- **The `documenter` agent writes everything else** in the public docs: the README's **What it can
  do** list, the roadmap's prose, its epic and wave tables, the wave notes, the Retros table and the
  guide pages (FAC-005). No script generates them, and CI does not generate them. The README list is
  no longer a generated part, so a pull request that changes it falls under FAC-012 items 1 and 2.
- **ADR 0020 is narrowed, not withdrawn.** The refresh branch `chore/roadmap-refresh` and its pull
  request stay, and so does the write scope, but the job writes only the status view between its
  markers. The FAC-012 item 6 exception covers only a diff of that view.
- Every other rule in ADR 0020 still holds: no write to `main`, no deploy or secret access, no
  approval or merge by the job, and any diff outside the markers fails rather than widens.

## Consequences
- Easy: the README list and the roadmap prose are written by the agent that knows the change, in
  the same PR, as before ADR 0020.
- Easy: the status view still refreshes without an agent, so the "what can start next" picture
  does not depend on someone remembering to update it.
- Hard: the README list and the roadmap prose can drift from the specs and the issues between
  changes. The check that catches a delivered requirement missing from the README (FAC-005 AC4)
  remains, but nothing checks the prose.
- Hard: CI still holds the narrow write credential ADR 0020 describes, for the status view only.
- Must not, without revisiting this record: let CI generate the README list or any prose; let the
  job write outside the status markers; or read the FAC-012 item 6 exception as covering a README or
  prose change.

## Verification
No test result was provided. Neither the refresh script nor the checks exist yet. This record only
sets the rule they must follow, and FAC-015 says so.

## Alternatives considered
- **Keep ADR 0020 as written:** CI also generates the README list. Rejected: the owner wants the
  agents to keep the public docs.
- **No CI write at all, and the agent refreshes the status view too:** keeps ADR 0001 intact. Rejected
  for the status view: it is the part that must stay current without anyone remembering to run it.
