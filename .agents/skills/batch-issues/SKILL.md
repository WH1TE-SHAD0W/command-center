---
name: batch-issues
description: "Inspect the live startable GitHub issues, organise them into conflict-free parallel tracks (4–6 per stage, at most 7 sequential issues per track), and output a ready-to-paste prompt for a new coordinator session that delivers them with persistent per-track subagents on the fast model. Each stage ends when its PRs' CI is green, then waits for the owner's `continue`. `--max` lifts the batching limits: every open issue, on up to 12 non-overlapping tracks, with no stops between issues. `--speed-run` merges the PRs that FAC-012 allows once they are reviewed and green, holds the rest for the owner, and does not stop in between; it combines with `--max`."
argument-hint: "[--max] [--speed-run] [optional: wave, max stages, or explicit issue list]"
disable-model-invocation: true
---

# /batch-issues — plan a staged multi-track delivery prompt

Input: `$ARGUMENTS`

When the owner invokes `/batch-issues`, **write no code**. Inspect the live startable issues and
output a **ready-to-paste prompt** for a new coordinator session.

**Mode:** remove the flags from `$ARGUMENTS` and read the rest as the filter. With `--max`, apply §5,
which replaces the parts of §1, §2 and §4 it names. With `--speed-run`, apply §6 on top of whichever
loop is in use. Ignore the section of a flag that was not given, and never add a flag yourself.

Resolve the repository once: `REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)`.

## 1. Inspect the live startable issues

```bash
gh issue list --repo "$REPO" --state open --limit 200 --json number,title,labels,milestone
gh pr list --repo "$REPO" --state open --json number,headRefName,body
gh api repos/$REPO/issues/<N>/dependencies/blocked_by --jq '.[] | [.number, .state] | @tsv'
```

- **Startable:** open, `status:ready`, every "blocked by" issue closed, no open PR that closes it
  (`Closes #N` in an open PR's body, or a branch `<type>/<N>-…`), every cited requirement
  `accepted` with no **Open:** line in `docs/specs/`. Leave out `type:epic`, `status:triage`,
  `status:blocked`, `status:in-review`, and `factory:lesson` issues the owner has not moved to
  `status:ready`.
- **Pick order:** `priority:high`, `priority:medium`, `priority:low`, then unlabelled; within a
  priority, features and bugs before chores, chores before approved factory lessons, lower number
  first. Fill tracks in that order; whenever a track frees up, give it the first listed issue that
  touches none of a running track's files. Keep no queue of your own in notes.
- `docs/roadmap.md` gives the wave and dependency picture; if `$ARGUMENTS` names issues or a wave,
  keep only those, still in pick order.
- Also read each issue's `Depends on` lines, so a locked issue can be scheduled in a later stage
  once its prerequisites are scheduled earlier.

## 2. Group into conflict-free tracks (4–6 per stage, at most 7 stages)

- **Isolation rule:** no two tracks in one stage touch the same module or file. Natural tracks
  follow the Laravel-style layout (`docs/architecture.md`): one API module (its controller, service,
  validation, MCP tools, kinds and enums), one web page and its components, docs, CI.
- **One schema track per stage:** `api/src/schema/`, `api/src/db.ts` and `api/migrations/` belong to
  a single track, one migration per stage, so the migration journal never collides.
- **Shared hot files:** never more than one issue per stage that adds dependencies
  (`package.json`, `package-lock.json`) or edits `api/src/modules.ts`, `api/src/routes.ts`,
  `api/src/app.ts`, `api/src/mcp.ts` or `docs/specs/factory.md`.
- **Chaining:** schedule a locked issue in stage k only if every open blocker is scheduled in a stage
  before k. Mark it with its prerequisites (`*(after #119)*`) so the coordinator checks they merged
  before dispatching stage k.

## 3. Agents and models

- **Per track, persistent subagents** on the fast model (Claude Code: `sonnet`; Antigravity:
  `flash`; OpenCode: the session's model): `developer` for the code and the spec Status lines,
  `tester` for the tests, `documenter` for the README and guide lines. Start them when the track's
  first stage begins and keep them for the whole run (an idle subagent costs nothing); send the next
  issue to the same subagent so it keeps its context, where your tool can resume one.
- **Reviewer:** `reviewer` on the main model for every PR; `pr-manager` opens it, `pr-reviewer`
  verifies it.

## 4. Output: the Stage table and the prompt

Present:
1. A **Stage × Track table**: each issue number and short title, at most 7 stages.
2. One fenced `text` block the owner pastes into a new session, holding the tracks
   (`track-a: #N1 -> #N2 -> …`), the agent setup from §3, and this **Stage Loop**:
   1. **Sync `main`:** `git fetch origin && git checkout main && git pull --ff-only origin main`,
      then each track branches `<type>/<N>-<slug>` in its own worktree
      (`git worktree add ../cc-<N> -b <branch> origin/main`, then `npm ci` there).
   2. **Gather once (coordinator):** `gh issue view <N> --repo "$REPO" --comments`, and the full text
      of each cited requirement from `docs/specs/`. Pass only the summary, the requirement IDs
      (`it("KIT-005 AC2: …")`), the target paths and the branch name to the track's subagents.
   3. **Implement and test (track):** the developer loads `implement` (plus `pii-sanitizer` or
      `docs-sync` when needed), the tester writes the tests, the documenter the README and guide
      lines; each commits its own slice. Before reporting, one verification run in the worktree, as
      in the `implement` skill (*Before you report*). Each sends one final report of at most 15
      lines: branch and commit, files changed, quoted test summary lines, decisions taken, open
      questions. The coordinator relays only what the owner needs.
   4. **Review and open the PR:** the coordinator checks the branch has commits
      (`git log --oneline origin/main..<branch>`), runs `reviewer` on that diff, sends each `BLOCK`
      back to the track, then `pr-manager` pushes the branch and opens one PR per issue with the
      `git-pr-summary` template (`Closes #N`), and comments the PR URL on `#N`. `pr-reviewer`
      verifies it.
   5. **CI loop (until green):** `gh pr checks <num> --watch`. Red: send the failing log
      (`gh run view <run-id> --log-failed`) to the track, push the fix, wait again. Never weaken a
      test or a check (`AGENTS.md` §3). "No checks reported" is not green: check
      `gh pr view <num> --json mergeable`; a PR that conflicts with `main` gets no run, so the track
      merges `origin/main` into the branch. The same failure after 3 fixes: report it as red, with
      its cause, at the stop.
   6. **Stop for the owner:** report the stage's PR URLs with their CI result and the next stage's
      issues, then **end the turn and wait for `continue`**. Never poll for merges. On `continue`,
      check the PR states once (`gh pr view <num> --json state`), pull `main`, and start the next
      stage with every issue whose blockers and previous issue on its track are in `main`. Name any
      issue held back and the PR it waits for.
   - **Retro note (after the final stage is green):** a short report of where turns were wasted
     (retries, re-reads, CI-fix rounds) and concrete factory suggestions for `/retro`. Never edit
     factory files inside a feature PR (`AGENTS.md` §5).
   - A closing line naming the Stage 1 issues to start now.

## 5. `--max`: every open issue, up to 12 tracks, no stops

`--max` lifts the **batching** limits only: the 4–6 cap, the 7-issue and 7-stage caps, the
startable-only and wave filters, and the stop after each stage. `AGENTS.md` §3, one issue = one PR,
review and green CI all still apply (only `--speed-run` lifts "never merge", and only as far as
FAC-012 allows, §6).

- **Scope (replaces the §1 filter):** every open issue matching the remaining arguments, including
  `status:triage` and locked ones. Leave out `type:epic` and issues with an open PR, and list what
  you left out and why under the table.
- **Tracks (replaces §2):** up to 12, by file ownership. Predict each issue's files from its ticket,
  its spec and `docs/architecture.md`; each path belongs to one track, and issues touching the same
  path share a track. Never split a module just to reach 12. One track owns the schema files and
  `api/migrations/`. The shared hot files of §2, plus `README.md`, `docs/guide/` and any shared
  `docs/specs/` file, have **one holder at a time**: a track asks for all it needs before starting an
  issue, merges the last green branch that changed them, and releases them when its PR is green or
  parked. Blockers come first; a blocker may sit on another track (`*(after #119, track-c)*`).
  Check the plan has no cycle.
- **Loop (replaces the §4 Stage Loop):** show a **Track table** (owned paths, then the full chain).
  The prompt states that the owner ran `--max`, that this lifts the `AGENTS.md` batching cap for this
  run, and the limits that still apply. Each track runs on its own:
  1. **Start** the next issue once the previous PR on the track and the issue's blockers are green
     or merged.
  2. **Branch** from the track's previous branch (the first from `origin/main`), then merge
     `origin/<branch>` of each blocker on another track that is not in it yet. Record
     `git rev-parse HEAD` as the issue's **start SHA**.
  3. **Build, review, open the PR** as in §4 steps 2–4, with the start SHA in place of `main`
     (`git diff --stat <start-sha>...HEAD`; the reviewer reads `<start-sha>..HEAD`). Open every PR
     with `--base main`; under *Approach*, name the PRs that must merge first and link the compare
     view `<start-sha>...<branch>`.
  4. **CI loop** as in §4 step 5; when green, go straight to the next issue.
  5. **Park** an issue (and everything that depends on it) when it is red after 3 fixes or needs an
     owner answer (`AGENTS.md` §1 *Ask only when*). The track continues from its last green branch.
- **Finish** when every issue is green or parked: the PRs in merge order, the parked issues with one
  numbered list of questions, then the retro note. On a later `continue`, check the PR states once,
  take up answered issues, and bring each open PR whose prerequisites merged up to date with a plain
  `git merge origin/main` and push (never a rebase or force-push). Squash merges can make that merge
  conflict on the prerequisite's own lines; resolve so that the branch's change and everything in
  `main` both survive, then take the branch back to green.

## 6. `--speed-run`: merge what FAC-012 allows, without stopping

By typing `--speed-run` the owner lets the coordinator merge this run's PRs without asking,
**within FAC-012** (`docs/specs/factory.md`, ADRs 0019 and 0022). The prompt says so in those words
and carries the gate, the merge steps and the loop changes below. If this section and FAC-012
differ, FAC-012 wins. Everything else in `AGENTS.md` still applies; an issue that needs an owner
answer is **parked** with everything that depends on it.

**Gate.** Merge only when all of these hold; otherwise **hold** the PR (open, reviewed, green) for
the owner:
- It is not a draft (a draft is the owner's hold), and it is not a change to the specs only.
- Every requirement it cites is `accepted` on `main` with no **Open:** line.
- `reviewer` approved its exact head commit; any later commit, including a CI fix or a merge of
  `main`, needs a new verdict.
- Every check on that commit is green.
- It changes no **gated area** (`gh pr diff <num> --name-only`, and the reviewer states it in its
  verdict): schema or migrations (`api/src/schema/`, `api/migrations/`), authentication or
  authorisation, a route that bypasses Access, a deploy or infrastructure setting (`wrangler.jsonc`,
  `.github/workflows/`), or the factory's own files (`AGENTS.md`, `CLAUDE.md`, `factory/`,
  `.agents/skills/` and the configs generated from them). In doubt, hold it.

**Merge steps (coordinator only, one PR at a time):**
1. `gh pr view <num> --json headRefOid,isDraft,mergeable,state`: `OPEN`, not a draft, `MERGEABLE`,
   and `headRefOid` is the approved commit. On `UNKNOWN`, ask again; on `CONFLICTING`, the track
   merges `origin/main` and the PR goes back through review and CI.
2. `gh pr checks <num>` exits 0 with every check (`typecheck`, `test`, `architecture`, `build`,
   `cloudflare-build`) passed. Pending, missing, cancelled or skipped is not green.
3. Comment on the PR: the commit, the checks and the reviewer's verdict the merge relies on
   (FAC-012 item 4).
4. `gh pr merge <num> --squash --match-head-commit <headRefOid>`. Never `--admin` or `--auto`.
5. Confirm the state is `MERGED`, then pull `main`.

**Effect on the loops:**
- **Without `--max`:** replaces §4 step 6. Merge or hold each PR once green, then start the next
  stage at once; an issue that depends on a held PR, or changes the same files, is not started.
- **With `--max`:** an issue starts when the previous PR on its track and its blockers are merged,
  or held and green. If they are all merged it branches from a fresh `origin/main`; if it stacks on
  a held branch, its PR contains the held commits and **is held too**.
- **Red after 3 fixes:** park it unmerged, with everything that depends on it.

**Finish** with one report: PRs merged; PRs held, in merge order, each with its gated area or the
held PR it stacks on; issues not started; parked issues with their questions. Then the retro note.
