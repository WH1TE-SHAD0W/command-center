# Architecture

> Target design. Nothing is scaffolded yet; update this file as the code lands.

## Deployed pieces

| Piece | Where | Role |
|---|---|---|
| `command-center` worker | `web/` | Astro server (`@astrojs/cloudflare`) with Svelte islands. Renders every page; gets data from the API over the service binding `API`. No D1 binding (ADR 0005) |
| `command-center-api` worker | `api/` | Hono app plus the MCP server at `/mcp` (ADR 0007). The only worker bound to D1, R2 and Queues. `workers_dev: false`; Hermes reaches it through the Astro worker's pass-through |
| Cloudflare Queues | on the API worker | Background jobs (ADR 0011); free plan: 10,000 operations a day, 24-hour retention |
| D1 `command-center` | binding `DB` | All structured data, accessed through Drizzle; tables prefixed per module (ADR 0010) |
| R2 bucket | binding `FILES` on the API worker | Recipe photos. **Private**; served at `/img/<key>` and resized with the Images binding (ADR 0008). Instagram media stays in the existing `img.lynxmedia.ie` bucket, owned by Hermes |
| KV namespace | binding `OAUTH_KV` on the API worker | The app's one shared KV namespace: OAuth state for `workers-oauth-provider` (ADR 0007) and the Access JWKS cache (`access:jwks:<host>`). Any module may use it for cache-like state under its own key prefix. The API keeps no state in isolate memory: **KV is the memory, D1 is the data** |
| Cron Trigger | on the API worker | External health checks every 5 min; daily pruning |
| Cloudflare Access app | `app.culak.eu` | Owner login and service tokens for machine clients |
| LAN probe | home lab | Checks `172.16.x.x` services and pushes results |
| Hermes | home lab | Nous Research's Hermes Agent, used through Telegram. The phone input channel; calls the MCP server (ADRs 0006, 0007) |

## Request flow

```
Owner browser
  └─▶ Cloudflare Access (SSO)  ── sets CF_Authorization cookie
        └─▶ command-center (Astro server worker)
              ├─ static asset? → serve from the Astro build
              └─ page          → render on the server; data via env.API.fetch(...)  (service binding)
                                   └─▶ command-center-api → accessAuth → routes.ts → controller → service → Drizzle → D1
              ├─ write         → Svelte island calls an Astro Action (zod) → env.API.fetch(...)
              └─ /img/<key>    → forwarded to the API → R2 + Images binding → cached response

Hermes (phone input)
  └─▶ https://app.culak.eu/mcp  (Access bypass; OAuth bearer token)
        └─▶ Astro worker forwards unchanged over the binding
              └─▶ command-center-api /mcp → workers-oauth-provider → module tools → same module functions → D1 / R2
  First connection: /authorize stays behind Access → owner signs in → token issued (ADR 0007)
  Photo: request_upload tool → one-time /uploads/<token> → Hermes PUTs bytes → API streams into R2

LAN probe
  └─▶ POST .../api/ingest/checks with an Access service token  (to be revisited in the watchtower section)
```

The API re-validates the `Cf-Access-Jwt-Assertion` header on every request (`accessAuth` in
`api/src/auth.ts`, using `jose`). It checks the RS256 signature against the team's JWKS, `aud`
(`CLOUDFLARE_ACCESS_AUD`), the issuer `https://<CLOUDFLARE_ACCESS_TEAM_DOMAIN>` and expiry, then
sets `c.var.accessJwt` to the verified claims. A missing or invalid token gets `401`; missing
configuration fails closed with `500`. The JWKS is cached in `OAUTH_KV` for an hour and refetched
from `https://<team>/cdn-cgi/access/certs` on a miss, or when a token names an unknown `kid` (key
rotation, at most every 30 s). Only the ADR 0007 machine paths skip the check: exactly `/mcp`,
`/token` and `/register`, anything under `/.well-known/oauth-`, and `/uploads/<one segment>`.

### MCP and OAuth (issue #15)

The API worker's export is `createWorker()` (`api/src/app.ts`): `workers-oauth-provider` in front
of the Hono app, with its state in `OAUTH_KV`. The provider serves `/token`, `/register` (dynamic
client registration) and `/.well-known/oauth-*`, and only lets `/mcp` through with a valid bearer
token. Everything else, `/authorize` included, goes to `createApp`, so `/authorize` passes
`accessAuth` like any page: no Access JWT, `401`. With one, it shows a consent page (client name,
redirect host, a warning for local redirects) and issues a code only after **Allow**
(`api/src/oauth.ts`). Client-supplied strings on that page go through Hono's `html` escaping. If the
`OAUTH_CONSENT_SECRET` worker secret (32+ characters) is set, an approval is remembered for 30 days
in a signed cookie and later authorizations of the same client skip the page; without it the page
shows every time. Access tokens live 1 h; refresh tokens 30 days, extended on every refresh.

`/mcp` is stateless streamable HTTP (`@modelcontextprotocol/server` v2, `api/src/mcp.ts`). Each
request builds a fresh server and asks every listed module to register its tools from
`src/mcp/<module>.ts` (`Module.mcp` in `modules.ts`). A tool gets `{ env, props, events }`: `props` is
`{ actor: "owner", sub }` from the Access login that approved the client, and `events` is the app's
event bus (see [Events](#events-plt-013)). The public origin
`https://app.culak.eu` is fixed in `oauth.ts` (the resource is `https://app.culak.eu/mcp`).

The web worker's middleware (`web/src/middleware.ts`, `web/src/lib/passthrough.ts`) hands `/mcp`,
`/token`, `/register`, `/authorize`, `/.well-known/oauth-*` and `/uploads/<one segment>` to the API
unchanged (`env.API.fetch(request)`) before any page runs.

Planned, not built yet: mapping the claims to `c.var.actor` (`{ kind: "owner" | "service", id }`),
after which ingest routes accept only `service` and UI routes only `owner`.

## Repository layout (ADR 0011, Laravel-style: split by type, one file per module)

```
package.json                  npm workspaces: api, web
api/
  wrangler.jsonc              DB, FILES, OAUTH_KV, queues, triggers.crons
  drizzle.config.ts           the one drizzle-kit config: reads src/schema/*.ts   (ADR 0013)
  migrations/                 drizzle-kit output, numbered (0000_<name>.sql); what Wrangler applies
    meta/                     drizzle-kit's journal and snapshots; never hand-edited
  src/
    worker.ts                 fetch + scheduled + queue handlers; wires env
    db.ts                     the one Drizzle instance: drizzle(env.DB, { schema })   (ADR 0013)
    app.ts                    createApp: middleware (Access JWT, deps) + router + /mcp
    routes.ts                 THE one router              ≈ routes/api.php
    modules.ts                explicit module list        ≈ bootstrap/providers.php
    auth.ts                   Access JWT middleware, bypass list, JWKS cache in KV
    controllers/<m>.ts        HTTP usage only             ≈ Http/Controllers
    services/<m>.ts           the logic; only place that queries  ≈ Services / Actions
    schema/<m>.ts             Drizzle tables + relations  ≈ Models
    schema/index.ts           re-exports every module's schema (the combined schema)
    validation/<m>.ts         zod from drizzle-zod        ≈ Http/Requests
    mcp/<m>.ts                MCP tools, usage only       ≈ Mcp/Tools
    events/                   typed event definitions     ≈ Events
    event-bus.ts              builds the one bus from the catalog and modules.ts
    listeners/<m>.ts          reactions to other modules' events  ≈ Listeners
    jobs/                     Cloudflare Queues consumers ≈ Jobs
    schedule.ts               cron entries                ≈ routes/console.php
    enums/<name>.ts           one fixed list per file     ≈ Enums
    kinds/<m>/<kind>.ts       interface implementations   ≈ Manager drivers
    connectors/<domain>/<provider>.ts   swappable providers  ≈ Socialite providers
  test/                       vitest + @cloudflare/vitest-pool-workers (workerd, local D1)
web/
  astro.config.mjs            output: "server", adapter @astrojs/cloudflare, integration @astrojs/svelte
  wrangler.jsonc              service binding API → command-center-api (no D1)
  src/lib/api.ts              typed hc<AppType> client over env.API
  src/layouts/Base.astro      nav + theme, shared by every page
  src/pages/                  the one web router: index.astro (dashboard), pages/<m>/…
  src/actions/index.ts        merges actions/<m>.ts (Astro Actions, zod)
  src/components/ui/          shared component library ("one style")
  src/components/dashboard/   one widget per module (server islands)
  src/components/<m>/         module-specific components
```

**Files per module** (kitchen as the example): `schema/kitchen.ts`, `validation/kitchen.ts`,
`services/kitchen.ts`, `controllers/kitchen.ts`, `mcp/kitchen.ts`, `enums/recipe-type.ts`,
its migrations in `migrations/`, entries in `routes.ts`, `modules.ts` and `schema/index.ts`; web: `pages/kitchen/`,
`actions/kitchen.ts`, `components/kitchen/`, `components/dashboard/kitchen.astro`.

## Module rules (ADR 0011)

```ts
// api/src/services/kitchen.ts: logic; the only place that queries
export const searchRecipes = (db: KitchenDb, q: SearchQuery) =>
  db.query.recipes.findMany({ where: active(recipes), with: { photos: true } });

// api/src/controllers/kitchen.ts: usage only
export const listRecipes = factory.createHandlers(zValidator("query", SearchQuery), async (c) =>
  c.json(await searchRecipes(c.var.db, c.req.valid("query"))));

// api/src/routes.ts: the one router
export const routes = new Hono<AppEnv>()
  .get("/api/kitchen/recipes", ...kitchen.listRecipes)
  .post("/api/kitchen/recipes", ...kitchen.createRecipe);
```

- Controllers, MCP tools, Actions, listeners and jobs call services; they never query.
- No module imports another module's files; they talk through typed events (synchronous), and
  background work goes on Queues. An architecture test enforces this.
- The dashboard renders one server-island widget per listed module, each fetching its own
  summary endpoint.

### Events (PLT-013)

`createAppEvents()` in `api/src/event-bus.ts` is the one place the bus is built: the catalog in
`events/index.ts` plus the `listeners` of each entry in `modules.ts`. `createWorker` builds it at
startup, so a listener for an unknown event stops the worker from starting. Emitters are handed the
bus and never import it, which would be an import cycle through `modules.ts`: a controller passes
`c.var.events` to its service, an MCP tool passes `context.events`.

## Ingest contract (LAN probe; the Hermes rows are superseded)

> Since ADR 0007, Hermes writes through MCP tools, not these endpoints. The `job-runs`, `ideas` and
> `checkins` rows are now MCP tools in the module specs (JOB-006, IDA-006, CHK-005), so those rows
> will not be built. Only `checks` stays an HTTP endpoint, for a future LAN probe; the watchtower
> starts without one (`docs/specs/watchtower.md`).

| Endpoint | Sender | Body (JSON) |
|---|---|---|
| `POST /api/ingest/checks` | LAN probe | `{ checks: [{ target, ok, latency_ms, checked_at }] }` |
| `POST /api/ingest/job-runs` | Hermes | `{ external_id, job, status, started_at, finished_at, summary }` |
| `POST /api/ingest/ideas` | Hermes | `{ external_id, captured_at, source, tags[], raw }` |
| `POST /api/ingest/checkins` | Hermes | `{ external_id, date, answers: {...} }` |

Rules: `content-type: application/json` only; size-capped; `external_id` makes a retry a no-op
(`INSERT ... ON CONFLICT(external_id) DO NOTHING`); response `{ accepted, duplicate }`. Free text
(`raw`, `summary`, `answers`) is stored but **never logged**.

## Scheduled work (`scheduled()` in `worker.ts`)

| Cron | Job |
|---|---|
| `*/5 * * * *` | HTTP(S) checks of public endpoints → `checks` rows |
| `0 3 * * *` | Prune `checks` older than 30 days; mark a LAN target `stale` if no push for 15 min |

Entries live in `api/src/schedule.ts`; the `scheduled()` handler dispatches them. Each entry calls
a service function, the same as routes do. These examples predate the watchtower spec: the
watchtower now starts with an UptimeRobot sync and stores no check data in D1 (WTC-003, WTC-004),
and the handler itself is PLT-015 (#104). Nothing here is built yet.
