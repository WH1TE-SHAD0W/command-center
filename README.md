# command-center

A single-user personal command centre on Cloudflare Workers: one place that shows and controls its
owner's day-to-day systems. Life modules (a recipe menu, habits, nightly check-ins) and engineering
modules (uptime, background jobs, an ideas backlog) plug into one shared platform. Input comes from
the browser on a laptop and from Hermes Agent over MCP on the phone.

It is built by a software factory of AI agents under one human owner, from living specs: see
[docs/specs/factory.md](docs/specs/factory.md).

## What it can do

Everything below is built, tested and live. Each line is a requirement from the module's spec;
anything else is planned (see the [roadmap](docs/roadmap.md)).

### Platform ([spec](docs/specs/platform.md))
- **PLT-001** The API answers a health check
- **PLT-002** Every API request carries a valid Cloudflare Access JWT
- **PLT-003** Only the machine paths (MCP, OAuth, one-time uploads) skip the Access check
- **PLT-004** Only modules listed in the registry exist
- **PLT-005** No module imports another module's files
- **PLT-006** One shared Drizzle instance and one migrations folder
- **PLT-007** The MCP server at `/mcp` is protected by OAuth
- **PLT-008** `/authorize` needs the owner's Access login
- **PLT-009** The web worker is an Astro server app on Cloudflare
- **PLT-010** The home page shows the API's health
- **PLT-011** The web worker forwards only the Access JWT to the API
- **PLT-012** The web worker passes the machine paths through to the API
- **PLT-013** Modules react to each other through typed synchronous events
- **PLT-014** The owner's day ends at 03:00 Europe/Dublin

### Kitchen ([spec](docs/specs/kitchen.md))
- **KIT-001** Recipe types are a fixed list in menu order
- **KIT-002** Recipe tags are a fixed, extendable list
- **KIT-003** A recipe holds every field the owner gives it
- **KIT-004** A recipe has photos
- **KIT-005** Creating a recipe refuses a duplicate, ignoring case and accents
- **KIT-006** A recipe can be updated
- **KIT-007** A recipe can be archived and unarchived, never deleted
- **KIT-008** Search finds recipes by name, tag or ingredient, ignoring accents
- **KIT-009** The kitchen has HTTP routes
- **KIT-010** Hermes manages recipes through MCP tools
- **KIT-011** Photos are uploaded through a one-time URL into R2
- **KIT-012** Recipe images are served resized
- **KIT-013** The menu page groups dishes by type
- **KIT-014** The recipe page shows the dish overview and photos
- **KIT-016** Attached photos are resized in the background
- **KIT-017** The recipe page shows the ingredients table
- **KIT-018** The recipe page shows the preparation steps
- **KIT-019** The recipe page archives and unarchives a dish, after a confirmation

### Check-ins ([spec](docs/specs/checkins.md))
- **CHK-006** The owner reads check-ins through read-only HTTP routes

### Character ([spec](docs/specs/character.md))
- **CHR-001** The character has up to six stats, from one shared fixed list

### Habits ([spec](docs/specs/habits.md))
- **HAB-001** Habit kinds are pluggable: yes/no, and counted with a target
- **HAB-002** Schedule kinds are pluggable: every day, weekdays, N times in a rolling window
- **HAB-003** A habit holds every field the owner gives it
- **HAB-004** A habit feeds one or several character stats through an XP equation
- **HAB-014** The habits module has RESTful HTTP routes for the browser
- **HAB-008** The day ends only at the 03:00 Europe/Dublin cutoff
- **HAB-009** Today's list shows every active habit, with its tick state and due flag; nothing is ever missed
- **HAB-010** Every event earns decimal points per stat, through a swappable calculation
- **HAB-015** The Routines page lists today's habits and ticks or unticks each with one click
- **HAB-018** The Bridge shows today's due habits, with how many are done, and an error card if the read fails
- **HAB-020** The Routines page shows protocol integrity and cycle harvest cards, each against the 30 days before

### Nightly check-ins ([spec](docs/specs/checkins.md))
- **CHK-002** Hermes submits a check-in in one call, and a second one for the same day is refused
- **CHK-003** The API works out the check-in's day, and Hermes may backfill

### Watchtower ([spec](docs/specs/watchtower.md))
- **WTC-005** Check kinds are pluggable, and only HTTPS is used now
- **WTC-006** A target's status is up, down or no data, from its last check

### Theme ([spec](docs/specs/theme.md))
- **THM-001** The interface renders through a swappable theme layer
- **THM-002** Modules and the API return meaning, never display words or colours
- **THM-003** Adding or removing a theme touches no module
- **THM-004** The Zora-style theme is the first and default theme
- **THM-005** Hermes is at the centre of the home page
- **THM-006** Holographic visuals are translated to a flat web page
- **THM-008** The theme speaks a starship's language

### Factory ([spec](docs/specs/factory.md))
How the app is built, as promises the factory keeps:
- **FAC-001** Every change is specified before it is built
- **FAC-002** Every requirement is proven by a test
- **FAC-003** Every change is reviewed against its spec before the owner sees it
- **FAC-004** The owner decides and merges; agents implement
- **FAC-005** The public docs always describe the app as it is today
- **FAC-006** The factory learns after every phase
- **FAC-007** Personal data never enters the repository
- **FAC-008** The whole factory is described in one place
- **FAC-016** The local login bypass is never committed or deployed
- **FAC-014** The factory files describe this repository

## Docs

| | |
|---|---|
| [Guide](docs/guide/) | Quick start and how to use what is built |
| [Roadmap](docs/roadmap.md) | Every issue, what depends on what, and what can start next |
| [Specs](docs/specs/) | What each module must do, requirement by requirement |
| [docs/](docs/) | Architecture, data model, development, deploys and ADRs |
| [AGENTS.md](AGENTS.md) | How an agent works in this repository |

## Stack

Two Cloudflare Workers: an Astro server with Svelte islands (`web/`) that the browser talks to, and
a Hono API with an MCP server (`api/`) reached only over a service binding. D1 through Drizzle, R2
for images, Cloudflare Access in front of everything. npm and Wrangler only.
