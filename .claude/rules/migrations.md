---
paths:
  - "api/migrations/**"
  - "api/src/schema/**"
---

# Schema and migration guardrails

1. **Never edit an applied migration** (ADR 0013). Change the schema in `api/src/schema/<module>.ts`
   and generate a new one with `npm run migrations:generate -w api`. Never hand-edit
   `api/migrations/meta/`. Never use `drizzle-kit push`.
2. **Review the generated SQL.** It runs on Cloudflare D1 (SQLite). A statement that drops, renames
   or rewrites a table that holds records needs the issue to say so. Nothing is ever deleted
   (ADR 0009).
3. **Schema and migrations must agree:** `npm run migrations:generate -w api` followed by
   `git status --porcelain api/migrations` prints nothing.
4. **Any schema choice the spec or the issue does not settle is asked, not defaulted** (`AGENTS.md`
   §1 item 5): tables, columns, types, defaults, nullability, indexes, constraints, stored enum values.
5. One schema file per module, table names prefixed with the module (`kitchen_recipes`), combined in
   `api/src/db.ts` (ADRs 0010, 0013). Links between modules are still undecided (`context.md` §8).
6. Store only what the module's spec needs. Personal data is the owner's, and the repository is
   public: fixtures and migrations hold synthetic data only.
7. Update `docs/data-model.md` via `documenter` when the schema changes.
8. Never apply migrations to the remote D1 database yourself; the owner does.
