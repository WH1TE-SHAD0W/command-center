---
paths:
  - "**/*.test.ts"
  - "api/test/**"
  - "web/test/**"
---

# Test guardrails

1. API tests run inside workerd with `@cloudflare/vitest-pool-workers`, against a local D1 with the
   migrations applied (`import { env } from "cloudflare:test"`, `createDb(env.DB)`). Test through the
   service or the route, not through internals.
2. Name the requirement ID from `docs/specs/` in each test (`it("KIT-005 AC2: refuses a duplicate")`),
   at least one `it` per acceptance item of each requirement delivered (ADR 0015). The spec
   traceability test checks the IDs.
3. **Synthetic data only**: invented dishes and habits, `example.test` hosts, generated keys. Never
   the owner's real habits, meals, check-ins, names or tokens. The repository is public.
4. Each test builds its own records with names of its own; no shared mutable state, no network.
5. Cover the boundary values the spec states (exactly-at and one-over limits) and the error
   statuses, not just the happy path.
