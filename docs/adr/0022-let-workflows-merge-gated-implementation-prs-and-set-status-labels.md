# 0022. Let workflows merge gated implementation PRs and set status labels

- **Status:** Accepted
- **Date:** 2026-12-11
- **Source:** Owner's answers on 2026-12-11 to the factory questions on FAC-012 and FAC-013
  (`docs/specs/factory.md`), "auto-merge will just merge so i can run unattended development".
  Widens ADR 0020's write access and changes one rule of ADR 0019.

## Context
ADR 0019 lets the factory merge an implementation pull request that meets a spec-backed gate, and
keeps every spec change waiting for the owner. Since FAC-004 AC1 was loosened, an agent settles a
routine gap itself and may write it into a spec as a `Default:` line. If that line counted as a spec
change, such pull requests would wait, and development could not run unattended. ADR 0020 limits
CI's write access to the roadmap refresh, which is too narrow to merge or to label issues.

## Decision
- An implementation pull request still merges under ADR 0019's gate when it adds `Default:`,
  History, Status or Delivered by lines to a spec, or lists decisions its agent took.
- A pull request that changes only specs, or touches a gated area, still waits for the owner.
- The owner holds a pull request back by turning it into a draft.
- One workflow may merge pull requests that pass the gate. A second, separate workflow may edit
  issue labels. Neither deploys, reads secrets beyond its own token or gets any other write access.

## Consequences
- Easy: work that matches its spec lands without the owner, including the choices made on the way.
- Hard: a decision an agent took, and its `Default:` line, can reach `main`, and so production,
  before the owner has read it. Overruling it takes a later change.
- Must not, without revisiting this record: let the merge workflow merge a gated area or a spec-only
  pull request, or give either workflow more than its one permission.

## Verification
No test result was provided. Neither workflow exists yet (#183, #186).

## Alternatives considered
- **Wait for the owner when a pull request adds a `Default:` line** (recommended to the owner):
  keeps observable behaviour read before it lands. Rejected: it stops unattended development.
- **A `hold` label** instead of a draft: rejected by the owner.
- **No workflow write access:** the owner keeps merging and agents keep setting labels.
