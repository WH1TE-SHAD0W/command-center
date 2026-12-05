# 0019. Let agents merge implementation PRs that meet a spec-backed gate

- **Status:** Accepted
- **Date:** 2026-12-04
- **Source:** Owner's decision on 2026-12-04, after a factory-efficiency review
  (`WH1TE-SHAD0W/command-center#172`); FAC-004 and FAC-012 (`docs/specs/factory.md`). Changes one
  rule of ADR 0014's loop and `CLAUDE.md` ("never merge").

## Context
Until now the owner merged every pull request, and `AGENTS.md`, `CLAUDE.md` and FAC-004 all said no
agent merges. The review found that agents open pull requests within minutes and then wait for the
owner, who merges them in bursts. The decision that matters happened earlier, in the spec pull
request the owner merged. Merging the implementation of an approved spec adds little, and the wait
holds up everything locked behind it. Merging also deploys: Workers Builds deploys `main` on push
(ADR 0001), so the gate has to be strict.

## Decision
An implementation pull request is merged by the factory, without the owner, when its issue cites
only requirements that are `accepted` on `main` with no **Open:** line, CI is green on its head
commit, the reviewer's verdict on that commit is approve, and it changes no gated area: schema or
migrations, authentication or authorisation, a route that bypasses Access, a deploy or
infrastructure setting, or the factory's own files. Every other pull request, including every spec
change, still waits for the owner. The merge is a squash and is recorded in a comment on the pull
request. The owner decides every design question in the spec, so the merge itself decides nothing.

## Consequences
- Easy: a change that matches its spec lands as soon as it is checked, and the work locked behind
  it unlocks at once. The owner's time goes to specs and to gated changes.
- Hard: a defect the reviewer and CI both miss reaches `main`, and so production, without a human
  looking at it. A wrong requirement does too, which makes spec review the real gate.
- The factory's own files are gated so that a pull request cannot loosen the gate that merges it.
- Must not, without revisiting this record: add a gated area's files to the automatic path, let an
  agent merge its own spec change, or merge on a verdict given for an earlier commit.
- `CLAUDE.md`, `AGENTS.md`, `docs/workflow.md` and the agents' limits change when FAC-012 is built,
  not before. Until then the owner merges.

## Verification
No test result was provided. FAC-012 is `accepted`, not built.

## Alternatives considered
- **Keep the owner as the only merger** (the current rule): safest, but it is the waiting that the
  review measured, with no extra safety for changes the spec already approved.
- **Merge only when the owner adds a label:** keeps a human click, which is most of the wait again.
- **Merge everything that is green, including schema and auth:** fastest, but a bad migration or an
  auth change cannot be taken back by reverting the commit.
