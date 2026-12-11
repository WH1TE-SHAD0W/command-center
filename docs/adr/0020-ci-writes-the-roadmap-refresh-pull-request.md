# 0020. Let CI write to its own roadmap refresh pull request, and to nothing else

- **Status:** Accepted, narrowed by [ADR 0021](0021-keep-only-the-roadmap-status-automatic-and-let-agents-write-the-docs.md) (the README list is no longer generated; the job writes only the roadmap's status view)
- **Date:** 2026-12-05
- **Source:** Owner's decision on 2026-12-05, recorded as the decision that FAC-015 left open
  (`docs/specs/factory.md`, FAC-015 and its History line); FAC-012 item 6, added by the FAC-015 spec
  PR #196 and now on `main`; ADR 0001 (the rule that GitHub Actions only verifies, which this changes
  for one job only); issue `WH1TE-SHAD0W/command-center#176`. This record does not amend ADR 0019.

## Context
ADR 0001's Decision says that GitHub Actions only verifies, and that Cloudflare Workers Builds deploys
on push to `main`. Under that rule CI writes nothing to the repository. FAC-015
generates the roadmap's state view (AC2) and the README's **What it can do** list (AC1) from the
specs and the GitHub issues. Those parts go stale the moment an issue closes or a requirement is
delivered, so a script has to run on issue and pull request events, or on a schedule. A script run
in CI can only keep the committed files current if CI can write them.

FAC-015 offered two ways to do that: commit straight to `main`, or open a pull request. Committing
straight to `main` would give CI a write path around review and the gate in ADR 0019, and a push to
`main` deploys (ADR 0001). A pull request that only touches generated parts is small and checkable.
FAC-012 item 6 lets the FAC-012 gate merge such a pull request once all CI checks pass, with no
reviewer approval and no cited requirement. Until FAC-012 item 6 is built, FAC-012 does not merge
anything: the owner merges the refresh pull request, as ADR 0019 does for the other gates. So the
write access is narrow: one branch, one pull request.

## Decision
The roadmap refresh job in CI may hold write access to the repository only to open and update its
own refresh pull request, on the branch `chore/roadmap-refresh`. The job writes only the two
generated parts that FAC-015 names, the README's **What it can do** list (AC1) and the roadmap's
state view (AC2), and only between their markers (AC3). It may not write to any other branch, and it
never pushes to `main`. Once FAC-012 item 6 is built, that item merges the refresh pull request when
all CI checks pass, and the job never approves or merges its own pull request; until then the owner
merges it. Of FAC-012 items 3 to 5, only the squash in item 3 applies to that pull request: it closes
no issue and has no reviewer verdict, so items 4 and 5 do not apply.

This record does not amend ADR 0019: ADR 0019's gate is unchanged, and this record adds a separate,
narrower path for the generated refresh pull request, cited to FAC-012 item 6. Every other rule in
ADR 0001 still holds as that record states it: GitHub Actions still only verifies, and Cloudflare
Workers Builds still deploys on push to `main`. This record adds one rule of its own: the job holds
no Cloudflare secret. Its one write credential is scoped to the branch `chore/roadmap-refresh` and
its pull request, and grants no write access to `main`.

## Consequences
- Easy: the generated parts (FAC-015 AC1 and AC2) refresh without an agent editing them, and each
  refresh is a reviewable diff.
- Hard: CI now has write access to the repository, which ADR 0001 did not give it. The grant is
  limited by what the job's credential can do, so the credential must be scoped to
  `chore/roadmap-refresh` and its pull request, not to `main`. How that scope is enforced is not
  decided here.
- Hard: a refresh pull request that is never merged leaves the roadmap stale until someone acts: the
  owner until FAC-012 item 6 is built, and FAC-012's gate after that.
- Hard: the FAC-012 item 6 exception covers only a diff that touches the generated parts. A refresh
  pull request that touches anything else falls under FAC-012 items 1 and 2, so the job must fail
  rather than widen its diff.
- Must not, without revisiting this record: let the job write to `main` or to any branch other than
  `chore/roadmap-refresh`; give it deploy, secret or Cloudflare access; let it edit anything outside
  the markers that FAC-015 AC3 defines; let it approve or merge its own pull request; or read the
  FAC-012 item 6 exception as covering any other pull request. Any other automated write needs its
  own ADR.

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
