# 0020. Let CI write to its own roadmap refresh pull request, and to nothing else

- **Status:** Accepted
- **Date:** 2026-12-05
- **Source:** Owner's decision on 2026-12-05, recorded as the decision that FAC-015 left open
  (`docs/specs/factory.md`, FAC-015 AC2 and its **Open:** line); FAC-012 (auto-merge of that pull
  request); ADR 0001 (the no-write-access rule this changes, for one job only); issue
  `WH1TE-SHAD0W/command-center#176`.

## Context
ADR 0001 decided that GitHub Actions only verifies: typecheck, tests and build. It holds no
Cloudflare secrets and writes nothing to the repository. FAC-015 generates the roadmap's state view
and the README's **What it can do** list from the specs and the GitHub issues. Those parts go stale
the moment an issue closes or a requirement is delivered, so a script has to run on issue and
pull request events, or on a schedule. A script run in CI can only keep the committed files current
if CI can write them.

FAC-015 offered two ways to do that: commit straight to `main`, or open a pull request that FAC-012
merges. Committing straight to `main` would give CI a write path around review and the gate in
ADR 0019, and a push to `main` deploys (ADR 0001). A pull request that only touches generated
parts is small and checkable, and FAC-012's gate can merge it. So the write access is narrow: one
branch, one pull request.

## Decision
The roadmap refresh job in CI may hold write access to the repository only to open and update its
own refresh pull request, on the branch `chore/roadmap-refresh`. It may not write to any other
branch, and it never pushes to `main`. The merge of that pull request is FAC-012's job (ADR 0019),
not the job's. Every other rule in ADR 0001 still holds: CI deploys nothing, holds no secrets in
the repository, and makes no D1 or Cloudflare writes.

## Consequences
- Easy: the generated parts (FAC-015 AC1 and AC2) refresh without an agent editing them, and each
  refresh is a reviewable diff that FAC-012's gate can merge.
- Hard: CI now has write access to the repository, which ADR 0001 did not give it. The grant is
  limited by what the job's credential can do, so the credential must be scoped to that branch and
  its pull request, not to `main`. How that scope is enforced is not decided here.
- Hard: a refresh pull request that is never merged leaves the roadmap stale until someone acts.
  This is the owner's to watch, or FAC-012's to clear.
- Must not, without revisiting this record: let the job write to `main` or any branch other than
  `chore/roadmap-refresh`; give it deploy, secret or Cloudflare access; let it edit anything outside
  the markers FAC-015 AC3 defines; or let the same job that writes the refresh also approve or
  merge it. Any other automated write needs its own ADR.

## Verification
No test result was provided. The job and the write scope are not built; this record only sets the
rule they must follow.

## Alternatives considered
- **Commit the refresh straight to `main`:** simplest, and the rest of ADR 0001 would still hold.
  Rejected because it bypasses review and the gate in ADR 0019, and every push to `main` deploys.
- **Keep CI read-only and have an agent run the refresh by hand:** keeps ADR 0001 intact, but the
  generated parts would depend on someone remembering to run the script, which is the drift
  FAC-015 exists to remove.
- **Give CI a general write token for all of `chore/*`:** more flexible, but it widens the write
  path well beyond one job. Rejected for the single branch named in the decision.
