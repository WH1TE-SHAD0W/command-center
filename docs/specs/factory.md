# Spec: factory

- **Module:** the software factory: its tool-neutral source in `factory/` and `.agents/skills/`, `AGENTS.md`, `CLAUDE.md`, the tool configs generated from them (`.claude/`, `.opencode/`, `opencode.json`, the rest of `.agents/`), and the Hermes worker skill · **Prefix:** `FAC` · **Epic:** none
- **Intent:** `AGENTS.md` · **ADRs:** 0012, 0014, 0015, 0019, 0023

## Purpose
command-center is built by a software factory of AI agents working under one human owner. This
file describes the whole factory: how a change travels from an idea to documented, merged code,
which agent does each step, and the hooks and rules that keep them in line. The requirements at the
end are the factory's promises, at the level you would show a customer.

## How a change travels

```
 Owner decides ─▶ 1 Spec ─▶ 2 Issue ─▶ 3 Code ─▶ 4 Tests ─▶ 5 Review ─▶ 6 Docs ─▶ 7 PR ─▶ Owner merges
                  spec-     issue-     developer  tester    reviewer   documenter pr-manager
                  writer    manager                         (vs spec)             pr-reviewer
                                                                                       │
                     8 Retro after each roadmap wave: factory-steward ◀───────────────┘
                       (lessons, spec drift, docs drift, delivered work re-checked against specs)
```

1. **Spec.** The owner's decision becomes numbered requirements in `docs/specs/<module>.md`, in a
   spec PR. The owner's merge approves it.
2. **Issue.** A work item that cites the requirement IDs it implements and sets the scope.
3. **Code.** Built against the cited requirements only. A gap goes back to step 1.
4. **Tests.** At least one test per acceptance item, named with the requirement ID.
5. **Review against the spec.** Every cited requirement delivered and tested, nothing built that no
   requirement asks for, security and privacy rules kept.
6. **Docs.** The README and the guide are updated in the same PR; the roadmap after the merge.
7. **PR.** Opened with a Lessons section, verified on GitHub. Nobody but the owner merges.
8. **Retro.** When a roadmap wave closes, the factory re-checks the delivered work against the
   specs, collects the lessons, and fixes itself with the owner's approval.

## Lanes, one rulebook

| Lane | When | How it reads the rules |
|---|---|---|
| Claude Code sessions | the owner works on the laptop, one session per issue | `CLAUDE.md` (imports `AGENTS.md`), the generated `.claude/` |
| OpenCode, Antigravity, Codex sessions | the same, from another coding tool (ADR 0023) | `AGENTS.md`, `.agents/skills/`, and the generated `.opencode/` + `opencode.json` or `.agents/` |
| `/build-feature` | one issue end to end, each step delegated to a subagent | the agents below |
| Hermes Kanban workers (ADR 0012, paused) | issues labelled `agent:ready`, in the background | the `command-center-worker` skill reads the same files |

## Agents (`factory/agents/`)

The source of every agent; `node factory/sync.mjs` writes each tool's copy (ADR 0023).

| Agent | Step | Writes | Limits |
|---|---|---|---|
| `spec-writer` | 1 | `docs/specs/` | asks the owner instead of inventing; never marks a requirement implemented |
| `issue-manager` | 2 | GitHub Issues (the only agent that does) | files nothing without the owner's go-ahead |
| `developer` | 3 | `api/src/`, `api/migrations/`, `web/src/`, `web/worker/`; the status line of delivered requirements | GitHub read-only; never pushes |
| `tester` | 4 | tests | never fixes code; synthetic data only |
| `reviewer` | 5 | nothing | read-only shell; blocks on spec mismatch, stale docs or a broken rule |
| `documenter` | 6 | `docs/` except `docs/specs/`, and the root `README.md` | read-only shell apart from committing docs |
| `pr-manager` | 7 | the PR (push + create) | runs only after the reviewer approves; never merges |
| `pr-reviewer` | 7 | one verification comment on the PR | read-only otherwise |
| `feature-builder` | 2–7 | nothing | supervisor: delegates every step, cannot edit |
| `builder` | any | what the one skill it loads allows (code, tests, a spec, docs or a factory fix) | a cheaper generalist for one well-scoped task; GitHub read-only; runs `verify-on-stop` |
| `factory-steward` | 8 | the factory files (`AGENTS.md`, `CLAUDE.md`, `factory/`, `.agents/skills/`, workflows, `ops/hermes-kanban/`), then regenerates the tool configs | fixes only lessons the owner approved; never pushes or merges |

## Skills (`.agents/skills/`)

| Skill | What it does |
|---|---|
| `/ticket` | drafts an issue from a one-line idea and files it after confirmation |
| `/build-feature` | runs steps 2–7 for one issue through the agents |
| `/retro` | runs step 8 for one roadmap wave |
| `feature-breakdown` | turns a feature into an epic and its tasks: the owner's questions, a spec PR, then the tasks citing requirement IDs, blocked-by links and the roadmap |
| `/git-commit`, `/git-pr-summary` | write the commit message and the PR body |
| `adr` | writes an Architecture Decision Record |
| `github-issues` | issue, label and status conventions |
| `pii-sanitizer` | privacy rules and the redaction helper |
| `implement` | the implementation and QA checklist, including the commit-trailer rule |
| `spec-author` | how to draft and edit a module spec |
| `docs-sync` | the public docs and ADR checklist for a PR (FAC-005) |
| `pr-verify` | the final check of an opened PR: body, linked issue, diff scope, privacy, CI |
| `batch-issues` | runs several non-overlapping issues in parallel, each on its own branch |
| `tasteofux` | a short UX intake before a new or materially changed screen or flow is designed or built, and a review of the result |

## Guards (`factory/guards/`), rules (`factory/rules/`) and the generator

| Guard | What it enforces |
|---|---|
| `sync` (`factory/sync.mjs`) | writes every tool's config from the source; `--check`, run by the architecture test, fails on a hand edit or a stale file (FAC-008) |
| `selftest` (`factory/guards/selftest.mjs`) | runs the same cases through the guards and the generated Antigravity hooks and OpenCode rules |
| `block-dangerous-commands` | blocks destructive shell commands for every agent |
| `commit-trailer` | a commit whose message the guard can see carries exactly one `Co-Authored-By:` value |
| `secrets-guard` | blocks printing, copying or staging a `.env` file, and writing a real-looking secret into any other file |
| `dev-bypass-guard` | blocks committing, deploying or printing the local login bypass (FAC-016) |
| `bash-guard` | per-agent shell modes: GitHub read-only, fully read-only, docs-only commits, branch push only, PR comments only |
| `tmp-write-guard` | lets `pr-manager` and `pr-reviewer` write only temp files |
| `verify-on-stop` | runs typecheck and tests when a session or agent stops |
| drift guard (`api/test/architecture/factory-drift.ts`, run by CI) | fails when a factory file describes another product or cites a file that does not exist (FAC-014) |
| `rules/api.md`, `web.md`, `migrations.md`, `tests.md` | path-scoped instructions loaded when those files are touched |

`lib.mjs` is the guards' shared helper. Enforcement differs per tool (Claude Code and Antigravity run
the guards; OpenCode gets generated permission rules; Codex and the Hermes workers get `AGENTS.md`);
`factory/README.md` has the table, and ADR 0023 the reasons.

## Requirements

### FAC-001 Every change is specified before it is built
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. New or changed behaviour exists first as numbered requirements in a module spec, approved by
     the owner.
  2. Work starts only from an issue that cites approved requirements with no open questions.

### FAC-002 Every requirement is proven by a test
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. Each delivered requirement has at least one test that names it.
  2. CI fails when a delivered requirement has no test, or a test names a requirement that doesn't
     exist or isn't delivered.

### FAC-003 Every change is reviewed against its spec before the owner sees it
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. A separate review agent checks each change against the requirements it cites, the security and
     privacy rules, and the docs, and blocks it when anything is missing or extra.
  2. The PR states which requirement each test proves.

### FAC-004 The owner decides and merges; agents implement
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. Every design decision is the owner's, who sets the default and vetoes by exception. An agent
     settles a routine implementation gap at its recommended option and records it; it asks, once
     and in one batch with numbered options, only about product behaviour the spec lacks, a
     contradiction of the spec, an ADR or an earlier answer, a gated change, any unsettled database
     schema choice, or personal data. It never re-asks a question the specs, issue, ADRs or an earlier answer already settle.
  2. No agent deploys or changes infrastructure settings on its own, and an agent merges only a
     change that FAC-012 allows.
- **History:** 2026-12-09: AC1 loosened at the owner's request: the factory kept asking after the
  spec existed, and most early questions were answered with the recommendation, so routine gaps are
  settled by default and only the listed kinds are asked. 2026-12-04: AC2 no longer says "no agent merges"; FAC-012 lets an agent merge an
  implementation PR that meets its gate (ADR 0019). The status stays `implemented`: until FAC-012
  is built no change is allowed, so the behaviour is the same.

### FAC-005 The public docs always describe the app as it is today
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. The README lists everything the app can do today, by module and requirement, and links to the
     guide, the roadmap and the specs.
  2. The guide has a quick start from a fresh clone to a running app, and a page for each module the
     owner can use.
  3. The roadmap shows every issue's state and what can start next.
  4. Each change keeps the README list and the guide current in the same PR. A feature PR does not
     edit the roadmap: the documenter agent updates the roadmap prose after the merge, in one PR per
     batch, and CI keeps the roadmap's status view current as FAC-015 says. CI catches a delivered
     requirement missing from the README.
- **History:** 2026-12-05: AC4 no longer has every change hand-edit the lists; FAC-015 generates the
  scriptable parts. 2026-12-06: AC4 gives the README list and the roadmap prose back to the documenter
  agent; CI keeps only the roadmap's status view (FAC-015, ADR 0021). The status stays `implemented`:
  what is built today still meets the wording. 2026-12-11: AC4 takes the roadmap out of the feature
  PR, because neighbouring state rows conflicted between feature PRs (#233, ADR 0021).

### FAC-006 The factory learns after every phase
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. Every PR records its lessons.
  2. When a roadmap wave closes, the delivered work is re-checked against the specs, and the
     lessons, spec drift and docs drift become tracked issues.
  3. The owner approves each fix, and the factory changes itself through a normal reviewed PR,
     preferring an automatic check over more instructions.

### FAC-007 Personal data never enters the repository
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. Specs, tests, fixtures, issues, PRs, lessons and logs use synthetic data only.

### FAC-016 The local login bypass is never committed or deployed
- **Status:** implemented
- **Delivered by:** #41 (the guards; the bypass itself is not built yet)
- **Acceptance:**
  1. A guard blocks every agent, in every tool that runs hooks, from putting `ENVIRONMENT=development` into a committed
     config file, from giving a deployed worker an `ENVIRONMENT` variable or secret, and from
     printing, copying, sending or staging a `.dev.vars` file.
  2. CI fails when a committed config file sets `ENVIRONMENT` to development, or a `.dev.vars` file
     is tracked. This also covers Hermes workers and people, who run no hook.
- **History:** 2026-12-22: AC1 covers every tool that runs the guards, not only Claude Code; the
  factory was made tool-neutral (ADR 0023). The status stays `implemented`.

### FAC-008 The whole factory is described in one place
- **Status:** implemented
- **Delivered by:** #94
- **Acceptance:**
  1. Every agent, skill, guard and rule in `factory/` and `.agents/skills/` is described in this file,
     and a test fails when one is missing.
  2. The tool configs are generated from that source, and a test fails when one is missing, stale
     or edited by hand.
- **History:** 2026-12-22: the factory made tool-neutral (ADR 0023): the source moved from `.claude/`
  to `factory/` and `.agents/skills/`; AC2 added. The status stays `implemented`: the same PR
  delivers AC2.

### FAC-009 Running the app from infrastructure as code is documented once it exists
- **Status:** accepted
- **Delivered by:** waits for the issue that turns the Cloudflare setup into infrastructure as code
- **Acceptance:**
  1. When the Cloudflare resources and settings are managed as code, the quick start provisions and
     runs the app from it.

### FAC-010 The owner answers each wave's open questions in one sitting
- **Status:** retired
- **Delivered by:** nothing; retired before it was built
- **Acceptance:**
  1. For each roadmap wave that has issues waiting on an **Open:** line or a **Decision needed**
     list, `spec-writer` produces one decision sheet. It lists each such item once, with its
     requirement ID, the question, numbered options, a recommended default, and whether it is
     reversible or gated.
  2. An item is **gated** when it touches a database schema, authentication or authorisation, a
     public route that bypasses Access, a deploy, or an infrastructure setting. Every other item is
     reversible.
  3. The owner answers the whole sheet by number. Each answer becomes a spec change that removes
     the **Open:** line it settles.
  4. A sheet holds no personal data.
- **History:** 2026-12-11: retired by the owner. FAC-004 AC1 now settles routine gaps at once and
  asks about the rest, so a sheet and a 48-hour default add nothing (#181, #182 closed).

### FAC-011 A reversible decision nobody vetoes is settled at its recommendation after 48 hours
- **Status:** retired
- **Delivered by:** nothing; retired before it was built
- **Acceptance:**
  1. A reversible item whose recommendation the owner has neither answered nor vetoed 48 hours
     after its sheet was published is settled at that recommendation. The requirement's History
     line says it was settled by default, and on which date.
  2. A gated item is never settled by default. It waits for the owner's answer.
  3. An answer or a veto given before the spec change merges replaces the default. A change after
     that is an ordinary spec change.
  4. A sheet states the date its items become default-accepted.
- **History:** 2026-12-11: retired by the owner. FAC-004 AC1 now settles routine gaps at once and
  asks about the rest, so a sheet and a 48-hour default add nothing (#181, #182 closed).

### FAC-012 A change that meets its spec merges without waiting for the owner
- **Status:** accepted
- **Delivered by:** waits for its issue
- **Acceptance:**
  1. An implementation pull request is merged without the owner when all of these hold: it is not a
     draft; every requirement it cites is `accepted` on `main` with no **Open:** line; CI is green on its head
     commit; the reviewer's verdict on that same commit is approve; and it changes no gated area:
     schema or migrations, authentication or authorisation, a route that bypasses Access, a deploy
     or infrastructure setting (`wrangler.jsonc`, workflows), or the factory's own files (`CLAUDE.md`,
     `AGENTS.md`, `.claude/`), so the gate cannot rewrite itself.
  2. Any other pull request, including every change that is only to the specs, waits for the owner
     to merge it. The spec lines an implementation pull request writes (**Status**, **Delivered by**,
     **History** and `Default:` entries) do not hold it back, and neither does its **Decisions
     taken** list: the owner overrules a decision with a later change.
  3. The merge is a squash, and the issue closes through its `Closes #N` line.
  4. The pull request carries a comment naming the checks and the verdict the merge relied on, so
     the owner can find and revert it.
  5. A new commit after the verdict withdraws it: the pull request waits for a new verdict.
  6. Exception to items 1 and 2: a pull request opened by the roadmap refresh job (FAC-015),
     whose diff touches only the status view between the markers in the roadmap, is merged by the FAC-012 gate
     once all CI checks pass, with no reviewer approval and no cited requirement. This is its one
     limit: a refresh pull request that touches anything else falls under items 1 and 2. Of items 3
     to 5, only the squash in item 3 applies. The `Closes #N` line, item 4 and item 5 do not apply,
     because a refresh pull request closes no issue and has no reviewer verdict. Every other pull
     request keeps items 1 to 5 unchanged.
  7. The reviewer's verdict is recorded as a check run on the head commit.
  8. The owner holds a pull request back by turning it into a draft.
- **History:** 2026-12-05: item 6 added. The roadmap refresh's own pull request (FAC-015) merges
  itself once CI passes, with no reviewer and no cited requirement, because it only regenerates the
  README capability list and the roadmap state view. Nothing else gets this exception.
  2026-12-06: item 6 narrowed to the roadmap's status view. The README list is no longer generated,
  so a pull request that touches the README falls under items 1 and 2 (ADR 0021). 2026-12-11: the
  owner settled the open items so development can run unattended: decisions an agent made do not
  hold a pull request back (items 1 and 2), the verdict is a check run and a draft is the hold
  (items 7 and 8), and a workflow may merge (ADR 0022).

### FAC-013 A step with a fixed answer is a script or a check, not an agent
- **Status:** accepted
- **Delivered by:** waits for its issue
- **Acceptance:**
  1. Gathering a ticket is one script run. It returns the issue's body and comments, the
     requirement IDs it cites, and each requirement's full text from the specs, and it flags a cited
     requirement that is not `accepted` or still has an **Open:** line. It fails when the issue
     cannot be fetched. Its output is handed to the later steps, so the issue is read once per run.
  2. A CI check fails a pull request whose body has no **Lessons** section, no `Closes #N` line, or
     no test line for a requirement ID its issue cites.
  3. The `status:*` label of an issue follows its pull request without an agent: in review when a
     pull request that closes it is open, and cleared when it closes.
  4. This file names the script or check that does each of these steps.
  5. The Hermes Kanban bridge keeps setting `status:in-progress` and `status:blocked` (ADR 0012).
     The workflow sets only `status:in-review`, and clears the status labels when the work closes.
- **History:** 2026-12-11: the owner let a workflow edit issue labels (ADR 0022). Item 5 settled by
  default.

### FAC-014 The factory files describe this repository
- **Status:** implemented
- **Delivered by:** #173
- **Acceptance:**
  1. No file in `factory/`, `.agents/`, `.claude/`, `.opencode/` or `AGENTS.md` names džingel as the project it works on, describes the
     `node:sqlite` runtime, a `Db` interface or its adapters, or the rules of another product, or
     cites a repository file, folder or `CLAUDE.md` section that does not exist.
  2. A CI check fails on any of these and names the file and the stale text.

### FAC-015 CI keeps the roadmap's status current; an agent writes the rest of the public docs
- **Status:** accepted
- **Delivered by:** waits for its issue
- **Acceptance:**
  1. The roadmap's status view is produced by a script from the GitHub issues: each issue's state
     and labels, its "blocked by" links, whether a cited requirement still has an **Open:** line,
     the groups (done, startable, needs the owner's decision, locked) and the dependency graph. CI
     fails when the committed status view differs from the script's output.
  2. When an issue closes, the refresh loads the issues that list it under "blocked by", and any of
     them with no open blocker moves from the locked group to the startable group. An open blocker is
     a "blocked by" issue that is still open. An issue with any open blocker stays in the locked group.
  3. The status view sits between markers. A change inside the markers that the script did not make
     fails CI, and the script never changes anything outside them.
  4. Everything else is written by an agent, the `documenter` agent under FAC-005: the README's
     **What it can do** list, the roadmap's prose, its epic and wave tables, the wave notes, the
     Retros table and the guide pages. No script generates them.
  5. A change to the issues refreshes the status view without an agent editing it.
  6. CI's write access is limited to the refresh branch `chore/roadmap-refresh` and its pull
     request, and to the status view, as ADR 0020 records and ADR 0021 narrows. The refresh pull
     request merges itself under the exception in FAC-012 item 6.
- **History:** 2026-12-05: the owner settled how the roadmap refreshes. It runs on issue and pull
  request events, and its result lands as a pull request that merges itself once its checks pass
  (FAC-012 item 6), not as a commit to `main`; ADR 0001's no-write rule changes for this job only,
  as ADR 0020 records. AC2 gains the dependency step: an issue closing moves the issues it blocks to
  the startable group once they have no open blocker. 2026-12-06: the owner moved everything except
  the status back to the agents. The generated README list (AC1 of the earlier wording) and the
  generated prose parts are dropped, and AC4 and AC5 now give them to the documenter agent. Only the
  status view stays automatic (ADR 0021). Nothing is built yet, so the status stays `accepted`.
