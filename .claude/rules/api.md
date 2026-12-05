---
paths:
  - "api/src/**"
---

# API module guardrails (Hono, Drizzle, workerd)

When modifying or generating code in `api/src/`:

1. **Layout and boundaries** (ADR 0011). Services hold the logic and are the only place that
   queries; controllers, MCP tools, Actions, listeners and jobs only call them. No module imports
   another module's files: modules talk through events, and the architecture test must pass. A new
   module is added to `api/src/modules.ts` explicitly.
2. **Data** (ADRs 0010, 0013). Drizzle only, one schema file per module, combined in
   `api/src/db.ts`. Parameterised queries only: never build SQL from strings.
3. **Validate every input server-side**, in HTTP routes **and** MCP tools, with the module's
   validation file (zod) and the limits its spec states. Reject with `400` and a generic
   `{ "error": "…" }`; never echo the input back.
4. **Status codes:** `201` create, `200` read, update and archive, `400` invalid input, `401`
   unauthenticated, `403` forbidden, `404` unknown id. A refused duplicate says which record it
   matches, as its requirement describes.
5. **Nothing is ever deleted** (ADR 0009): archive instead. No `DELETE` in module SQL outside a
   documented prune job.
6. **Access.** Every route is behind Cloudflare Access and the API validates the Access JWT itself.
   A public route needs an explicit allowlist entry and an ADR; a new route without either is a
   blocker.
7. **The worker cannot reach the LAN.** Local data is pushed into `/api/ingest/*`, idempotently by
   `external_id`; never design a route that calls `172.16.x.x` or reads `/opt/data`.
8. **Privacy and observability.** Personal data (reflections, habits, meals, travel) never goes in
   logs or errors; log ids and outcomes only. Use `redact()` from the `pii-sanitizer` skill for any
   free text that must be logged.
9. **Testing obligation:** one test per acceptance criterion, naming the requirement ID, in
   `api/test/` with synthetic fixtures (written by `tester`).
10. Keep `docs/architecture.md` and the module's page in `docs/guide/` in sync (handled by
    `documenter`).
