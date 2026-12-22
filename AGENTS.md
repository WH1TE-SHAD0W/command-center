# AGENTS.md — how an agent works in this repository

For any coding agent (Hermes Agent, Claude Code, OpenCode, Codex, Antigravity…). Follow it exactly.
When something here conflicts with your own default workflow, **this file wins**. It is the one
rulebook: `CLAUDE.md` only imports it and `context.md`. The factory (agents, skills, path rules and
guards) has its source in `factory/` and `.agents/skills/`; `node factory/sync.mjs` generates each
tool's config from it (ADR 0023), and `factory/README.md` is its map.

## The repository

A single-user personal command centre (`app.culak.eu`): Astro server + Svelte (`web/`) → Hono + MCP
(`api/`) → D1/R2, on two Cloudflare Workers, built and run with npm + Wrangler only (no Bun).

### Sources of record
- **Intent:** `context.md`. Why each decision was made: `context/brainstorm-log.md`.
  Decisions: `docs/adr/`. How it works today: `docs/`.
- **Behaviour:** the living module specs in `docs/specs/` (ADR 0015). A requirement exists only
  there, as a numbered ID such as `KIT-005`. New or changed behaviour goes into a spec PR first.
- **Tickets:** GitHub Issues in the repository behind `origin` (`git remote get-url origin`).
  Resolve `owner/repo` from `origin` for every `gh` call. Take the issue number from the request; if
  it cannot be fetched, stop and say so. Never substitute a similar issue. An issue is a work item:
  it cites the requirement IDs it implements and sets the scope.
- When the spec, the ticket, `context.md` and the code disagree, the spec decides the behaviour and
  the ticket decides the scope. Report the disagreement; never settle it in code.

### Boundaries
- Application code: `api/src/`, `api/migrations/`, `web/src/`, `web/worker/` (owned by `developer`).
  Tests: `**/*.test.ts`, `api/test/`, `web/test/` (owned by `tester`). Docs: `docs/` and the root
  `README.md` (owned by `documenter`), except `docs/specs/` (owned by `spec-writer`; an
  implementation PR changes only the Status and Delivered by lines of what it delivers). Factory
  files: `AGENTS.md`, `CLAUDE.md`, `factory/`, `.agents/skills/` and the configs generated from
  them (`.claude/`, `.opencode/`, `opencode.json`, `.agents/`), `.github/workflows/`,
  `.github/ISSUE_TEMPLATE/`, `ops/hermes-kanban/` (owned by `factory-steward`, through approved
  `factory:lesson` issues, ADR 0014). Never edit a generated config by hand: edit the source and run
  `node factory/sync.mjs`.
- `context.md` is human-owned intent. Edit it only when the human asks.
- Never change `wrangler.jsonc` bindings or IDs, deploy, or apply remote D1 migrations unless the
  human explicitly asks.
- Keep the architecture (ADRs 0010, 0011, 0013):
  - **Data:** Drizzle with one schema file per module, combined into one shared instance
    (`api/src/db.ts`). Never edit an applied migration; generate a new one into `api/migrations/`
    with `npm run migrations:generate -w api` and review it. Never hand-edit `api/migrations/meta/`.
  - **Layout:** Laravel-style, split by type, one file per module. Services hold the logic and are
    the only place that queries; controllers, MCP tools, Actions, listeners and jobs only call them.
  - **Boundaries:** no module imports another module's files. Use events, and the architecture test
    must pass. New modules are added to `api/src/modules.ts` explicitly.
  - **Types:** fixed lists are one enum file each in `enums/`; kinds with behaviour implement an
    interface in `kinds/<module>/`.
  - **Nothing is ever deleted**: archive instead (ADR 0009).
- The worker cannot reach the LAN. Anything local is pushed into `/api/ingest/*`; never design a
  route that expects to call `172.16.x.x` or read `/opt/data`.

### Planning, testing, commits
- Before editing, give a short plan: which files change, which tests are added, and which
  acceptance criterion each change serves.
- Every business-logic change gets at least one test per acceptance criterion: Vitest with
  `@cloudflare/vitest-pool-workers` (inside workerd, local D1, migrations applied). Synthetic
  fixtures only, never real habits, meals or check-ins.
- Never claim tests pass without running them. Quote the summary line.
- Follow §2 for the issue → branch → PR flow (`docs/workflow.md` is the owner's side). Work on a
  branch `<type>/<N>-<slug>`, never on `main`. Use Conventional Commits with `Refs #N` and exactly
  one `Co-Authored-By:` trailer (the `implement` skill, "Commit trailer"; a guard checks it). Stage
  only your own files.

### Privacy & security
- Personal data (reflections, habits, meals, travel) never goes in logs, errors, fixtures, issues
  or commits. The repo is public.
- Every route is behind Cloudflare Access, and the API also validates the Access JWT. Public routes
  need an explicit allowlist entry and an ADR.
- Validate all input server-side (HTTP routes **and** MCP tools) and use parameterised SQL. Render
  user content only through Svelte's or Astro's escaping, never `{@html}`, `set:html` or
  `innerHTML`. No external fonts, CDNs or analytics.
- The browser talks only to the Astro worker; the Astro worker reaches the API only over the
  service binding; only the API binds D1 and R2.

### Commands
```
npm install
npm run migrate:local -w api   # local D1
npm run dev:api                # wrangler dev, api worker on :8787
npm run dev:web                # astro dev on :4321, proxies /api
npm run typecheck -w api
npm test -w api                # vitest in workerd
node factory/sync.mjs          # regenerate the tool configs after a factory change
node factory/guards/selftest.mjs   # the guards give the same answers in every tool
```

## 0. Read before every task

1. `context.md`: what the app is and why. §8 lists what is still **undecided**.
2. *The repository* above: the architecture rules and boundaries.
3. `docs/README.md`, then the ADRs in `docs/adr/` that touch your task. ADRs are binding.
4. The module's spec in `docs/specs/` and every requirement the issue cites (`Implements: KIT-005`).
   The requirements are what you build; the issue only sets the scope.
5. `docs/architecture.md`: the folder layout and which files belong to a module.
6. `context/brainstorm-log.md`, only when you need to know *why* a decision was made.

## 1. The owner decides; you implement

- The owner decides by **setting the default and vetoing by exception**, not by answering every
  gap. Of 66 early questions, 41 were answered with the recommended option (13 with another one,
  8 with a typed reply, 4 had no recommendation), and the owner asked for fewer questions.
- **Decide and record (the default).** If the spec, the issue or the docs leave a gap in
  implementation detail outside the database schema (names, env var names, libraries and versions,
  enum values, limits, error statuses, ordering, file layout, CI settings, what a refusal says),
  pick the option you would have recommended, carry on, and record it:
  - behaviour a user or Hermes can observe → a one-line `Default:` entry in the module's spec through
    `spec-writer`, with a History line "settled by default, <date>";
  - everything else → the PR's **Decisions taken** line (add it under *Approach*): the choice, the
    alternative you rejected, and why. The owner vetoes by commenting; a veto is an ordinary change.
- **Ask only when** (then comment on the issue with numbered options and your recommendation, and
  wait):
  1. the choice adds, removes or changes product behaviour the spec does not describe;
  2. it contradicts the spec, an ADR, `context.md` or an earlier owner answer;
  3. it is gated and cannot be undone by a later ordinary PR: a deploy, a remote migration, a
     `wrangler.jsonc` binding or ID, authentication or authorisation, a route that bypasses Access,
     deleting data;
  4. it exposes personal data or anything the public repository must not hold;
  5. it touches the database schema in any way the spec or the issue does not already settle: a
     table, a column, its name, type, default or nullability, an index, a constraint, a stored enum
     value or a migration.
- **Never re-ask.** Before asking, search the spec, the issue and its comments, the ADRs and
  `context/brainstorm-log.md`; a question already answered there is not asked again. A message the
  owner typed instead of picking an option is the answer. Where two owner answers disagree, the
  later one wins; record it, don't ask which.
- **Batch.** Ask at most once per issue. Put every item that must be asked in one numbered list,
  with the routine items marked ★ so "accept all ★" answers them in one line.
- A gap in a requirement is fixed by a spec PR (`spec-writer`) before the code when it falls under
  *Ask only when*; a routine one is settled by default in that spec as above.
- Never change `context.md`, an ADR's decision, or `wrangler.jsonc` bindings or IDs, unless the
  issue explicitly asks.
- Record every owner decision or convention where every lane reads it: a spec PR, the issue, or a
  repository file. Never keep one only in an agent's local memory, which the Hermes workers and CI
  never see (#101).
- Features are epics and tasks are issues, and every issue belongs to an epic. Breaking a feature
  down follows `.agents/skills/feature-breakdown/SKILL.md`.

## 2. One issue → one branch → one PR → the owner merges

The owner starts a task by naming an issue, for example "work on command-center#12".

```bash
# 1. Read the task: the body and all comments; the newest comments are the current state
gh issue view <N> --repo WH1TE-SHAD0W/command-center --comments

# 2. Start from an up-to-date main
git fetch origin && git checkout main && git pull --ff-only origin main

# 3. Branch: <type>/<N>-<short-slug>
#    types: feat, fix, refactor, docs, test, ci, chore
git checkout -b feat/<N>-<slug>

# 4. Work in small commits (Conventional Commits, issue in the body)
git add <only the files you changed>          # never `git add -A` / `git add .`
git commit -m "feat(kitchen): add recipe schema" -m "Refs #<N>"

# 5. Verify locally (see §4); everything must pass

# 6. Push your branch and open the PR
git push -u origin HEAD
gh pr create --repo WH1TE-SHAD0W/command-center --base main \
  --title "feat(kitchen): add recipe schema" \
  --body-file <file with the sections below>

# 7. Watch CI; fix failures caused by your change (max 3 attempts, then comment and stop)
gh pr checks --watch

# 8. Comment the PR link on the issue, then STOP
gh issue comment <N> --body "PR: <url>, CI: <green|red, why>"
```

**PR title:** a Conventional Commit, `<type>(<module>): <what>`. It becomes the squash commit on
`main`.

**PR body sections**, in this order:
```
## Problem        what the issue asks, in one or two sentences
## Approach       what you changed and why; files touched
## Tests          one line per requirement ID → the test that names it; the test summary line
## Risk           what could break; migrations generated (yes/no, reviewed?)
## Exclusions     what you deliberately did not do
## Questions      open points for the owner (or "none")
## Lessons        what the factory should learn (or "none"): retries, re-asked questions,
                  wrong assumptions, hook/CI/tool friction, and the fix you would suggest

Closes #<N>
```

## 3. Hard rules

- **Never merge** a PR, never push to `main`, never force-push, never rewrite pushed history. The
  owner merges (squash) and deletes the branch.
- One issue = one PR. Don't fix unrelated things; mention them under *Exclusions* instead. If an
  issue is too big for one PR, comment and suggest a split before starting.
- Never deploy (`wrangler deploy`, `npm run deploy*`), never apply **remote** D1 migrations, never
  create or delete Cloudflare resources.
- Never delete data or files that hold records. Archive instead (ADR 0009). No `DELETE` in module
  SQL outside the documented prune jobs.
- Never edit an applied migration or `api/migrations/meta/` by hand (ADR 0013).
- **The repository is public.** No secrets, tokens or real personal data (habits, check-ins,
  recipes, names) in code, fixtures, commits, issues or PRs. Use synthetic data only.
- Never weaken a test or a check to get CI green. If a check is wrong, say so in the PR.

## 4. Verify before you push

The commands exist once the scaffold issues (epic E0) have landed. Until then, the scaffold issue
you are working on defines them.

```bash
npm ci
npm run typecheck -w api && npm run typecheck -w web
npm test -w api && npm test -w web
npm run migrations:generate -w api && git status --porcelain api/migrations   # must print nothing: schema and migrations agree
npm run build -w web
```

- There must be at least one test per requirement the PR delivers, with the ID in its name
  (`it("KIT-005 AC2: …")`), and the PR sets those requirements to `implemented` in the spec. The
  spec traceability test fails otherwise. Quote the real summary line in the PR, and never claim a
  pass you didn't see.
- The same PR updates the public docs (FAC-005): the `README.md` capability list for every
  requirement it implements, the module's page in `docs/guide/`, and the quick start if running
  changed. It does not edit `docs/roadmap.md`: its PR body names the issue on a `Closes #N` line,
  and the documenter updates the roadmap after the merge, in one PR per batch, so neighbouring
  state rows never conflict.

## 5. The learning loop (ADR 0014)

- Fill **Lessons** honestly in every PR. Describe the mechanism, never personal data. "none" is
  fine when nothing went wrong; habitual "none" is not.
- When every issue of a wave in `docs/roadmap.md` is closed, a session runs `/retro <wave>`.
  `factory-steward` turns the Lessons into `factory:lesson` issues; the owner approves them
  (`status:ready`); the steward fixes each one in its own PR, preferring a hook, test or CI check
  over more text. The owner merges.
- Never fix a factory problem inside a feature PR. Put it under Lessons instead.

## 6. Where code goes

Follow `docs/architecture.md`: the Laravel-style layout, split by type, one file per module.
Services hold the logic; controllers, MCP tools, Actions, listeners and jobs only call services. No
module imports another module's files; modules talk through events.
