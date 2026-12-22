---
name: implement
description: "Implementation and QA checklist for command-center features and fixes (the Hono API in api/, the Astro + Svelte web worker in web/, Drizzle migrations, and Vitest tests in workerd). Load when writing application code or tests."
---

# Implement — code & test checklist

## Code rules (ADRs 0009, 0010, 0011, 0013)
- **Scope:** `api/src/`, `api/migrations/`, `web/src/`, `web/worker/`. Smallest change that
  satisfies the cited requirements; no speculative features.
- **API (`api/`, Hono):** services hold the logic and are the only place that queries; controllers,
  MCP tools, Actions, listeners and jobs only call them. No module imports another module's files:
  modules talk through events, and the architecture test must pass. A new module is added to
  `api/src/modules.ts` explicitly. Fixed lists are one enum file each in `enums/`; kinds with
  behaviour implement an interface in `kinds/<module>/`.
- **Data (D1, Drizzle):** one schema file per module, combined in `api/src/db.ts`; parameterised
  queries only. Never edit an applied migration or `api/migrations/meta/`; generate a new one with
  `npm run migrations:generate -w api` and review its SQL. Ask instead of defaulting an unsettled
  schema choice (`AGENTS.md` §1). Nothing is ever deleted: archive instead (ADR 0009).
- **Input:** validate every input server-side, in HTTP routes **and** MCP tools, with zod and the
  limits the spec states; generic errors that never echo the input.
- **Access and the LAN:** every route is behind Cloudflare Access and the API validates the Access
  JWT; a public route needs an allowlist entry and an ADR. The worker cannot reach the LAN: local
  data is pushed into `/api/ingest/*`, idempotently by `external_id`.
- **Web (`web/`, Astro server + Svelte islands):** the browser talks only to the Astro worker, which
  reaches the API only over the service binding; only the API binds D1 and R2. Render user content
  only through Svelte's or Astro's escaping, never `{@html}`, `set:html` or `innerHTML`. No external
  fonts, CDNs or analytics.
- **Privacy:** personal data (reflections, habits, meals, travel) never goes in logs, errors,
  fixtures, issues or commits; use the `pii-sanitizer` skill for any free text that must be logged.
- **Never** change `wrangler.jsonc` bindings or IDs, deploy, or apply remote D1 migrations unless
  the owner explicitly asks.
- **Spec status:** set each delivered requirement's **Status** to `implemented` and fill
  **Delivered by** in `docs/specs/`; for a routine gap, add its `Default:` and a **History** line
  ("settled by default, <date>"); change nothing else in the spec.

## Test rules (`factory/rules/tests.md`)
- **API:** Vitest inside workerd with `@cloudflare/vitest-pool-workers`, against a local D1 with the
  migrations applied; test through the service or the route, never a mocked database.
- **Traceability (ADR 0015):** at least one test per acceptance item naming the requirement ID
  (`it("KIT-005 AC2: refuses a duplicate")`).
- **Synthetic data only:** invented dishes and habits, `example.test` hosts, generated keys.
- **Adversarial cases (apply what fits):** empty and whitespace strings, exactly-at and one-over
  limits, unknown ids (404), SQL metacharacters and `%`/`_`, accent-insensitive search ("halusky"
  finds "halušky"), HTML/script payloads rendered as plain text, 401/403 Access checks, retried
  ingest or MCP calls with the same `external_id`, archived records refused where the spec says so.

## Commit trailer
Every commit ends with exactly one `Co-Authored-By:` line, naming the model that wrote the commit,
as the session's attribution note gives it. A brief that names another model does not change it;
never ask about it in a report. The `commit-trailer` guard refuses a commit with no such line or
with two different ones.

## Before you report
- **No chatter:** no progress updates or "ready to implement" turns; start at once and send one
  final report when done (or blocked).
- **One verification run:** `git diff --stat main...HEAD` is non-empty, `git status --short` shows
  no uncommitted tracked edits, and these pass:
  ```bash
  npm run typecheck -w api && npm run typecheck -w web
  npm test -w api && npm test -w web
  npm run migrations:generate -w api && git status --porcelain api/migrations   # prints nothing
  npm run build -w web                                                          # when web/ changed
  ```
  Quote the real Vitest summary lines; never claim a pass you did not see.
