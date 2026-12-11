# Roadmap

> Every open GitHub issue in `WH1TE-SHAD0W/command-center`, how the issues depend on one another,
> and what can start now. The issues are the source of record for the work, and the specs in
> `docs/specs/` are the source of record for behaviour (ADR 0015): this page only arranges them.
> The edges come from each issue's **Notes → Depends on** line, and the same edges are set as
> GitHub's native "blocked by" links. Where an issue gives no dependency, none is drawn and no order
> is invented. Snapshot taken 2026-11-29, after the Zora page breakdown (one epic per page, one
issue per widget, designs in `docs/design/zora/`).

**Features are epics, tasks are issues** (owner, 2026-11-28). An epic is a feature: a page, a module
and a fully working data flow. Every issue belongs to an epic. How a feature is broken down is in
`.claude/skills/feature-breakdown/SKILL.md`.

## Where things stand

| State | Meaning | Issues |
|---|---|---|
| **Done** | closed (merged) | #9, #10, #11, #12, #13, #14, #15, #16, #17, #36, #40, #42, #52, #75, #89, #94, #18, #20, #19, #22, #21, #92, #133, #25, #23, #24, #146, #72 |
| **Startable** | every dependency is closed and nothing is undecided in its requirements | |
| **Unblocked, needs your decision** | every dependency is closed, but a cited requirement still has an **Open:** line (or the issue has a **Decision needed**) | #41, #54, #58, #59, #68, #69, #78, #104, #105, #107, #114, #115, #157, #212 (needs a new ADR) |
| **Locked** | at least one dependency is still open |–#26, #60–#67, #70–#71, #73–#74, #79–#85, #88, #106, #108–#113, #116–#124, #127, #134–#145, #147–#150 |
| **Design pending** | no page design yet, even once unlocked | #86, #87, #125, #126 |
| **Blocked outside this repo** | waits for work elsewhere | #4 (the portfolio's own worker first) |
| **Spec first** | epics with no spec and no tasks yet | #98 Travel, #99 Revolut finance |
| **Idea, not decided** | needs its open questions answered (and maybe an ADR) | #7, #28, #29, #30, #31, #32, #198, #199, #209 |
| **Factory lesson** | waits for the owner's approval (`status:ready`, ADR 0014) | #101 |
| **Awaiting owner merge** | open pull request, not merged yet | #213 and #214 (#70), #215 and #216 (#72), #217 (#118) |

Every new module task (#58 onward) cites requirements that still have **Open:** lines. They start
once a spec PR settles those items. The decisions themselves live in the specs, not here. The page
and widget tasks also carry a **Decision needed** list wherever the Stitch design goes beyond its
requirement (owner, 2026-11-29: file now, settle in a spec PR before the task starts).

## Epics

| Epic | Feature | Spec | Tasks |
|---|---|---|---|
| #130 | Bridge, the home page | `theme.md` (THM-005, THM-007), PLT-010 | #135 |
| #131 | Captain's Record, the character page | `character.md` (CHR) | #137–#141 |
| #6 | Kitchen recipe menu: the Replicator pages | `kitchen.md` (KIT) | #16–#26, #146–#148 |
| #56 | Shared module foundation, and the shell of every page | `platform.md` (PLT-013 to PLT-016), `theme.md` | #58, #68, #104, #92, #133, #134, #157 |
| #57 | Cron jobs: the Tasks page (with #132, supersedes #1) | `jobs.md` (JOB) | #59–#67 |
| #132 | Nightly check-ins: the Evening Log (split from #57) | `checkins.md` (CHK) | #69–#74, #144, #145 |
| #77 | Meetup ideas backlog: the Star Chart (supersedes #3) | `ideas.md` (IDA) | #78–#88 |
| #102 | Uptime Watchtower: the Systems page (supersedes #2) | `watchtower.md` (WTC) | #105–#113, #136, #149, #150 |
| #103 | Habits: the Routines page (supersedes #5) | `habits.md` (HAB), CHR-001, CHR-007 | #114–#127, #142, #143 |
| #98 | Travel: Google Maps, Strava, Garmin, related Dawarich | none yet | ideas #28, #31, #32 |
| #99 | Revolut finance | none yet | none yet |
| #100 | Software factory | `factory.md` (FAC) | #75 ✅, #101 |

**One epic per page** (owner, 2026-11-29): each page of the Zora design belongs to one epic, and
each widget on it is one issue. A module's dashboard widget sits on the Bridge but stays in its
own page's epic. **Queued:** the character module's own breakdown (`character.md`, #30), after
habits; its data and API tasks go into #131. **Not an epic here:** #4, the portfolio redesign,
which lives in `WH1TE-SHAD0W/portfolio`.

## Dependency graph

```mermaid
flowchart LR
  classDef done fill:#14532d,stroke:#22c55e,color:#fff
  classDef ready fill:#1e3a8a,stroke:#60a5fa,color:#fff
  classDef decide fill:#713f12,stroke:#facc15,color:#fff
  classDef design fill:#3b0764,stroke:#c084fc,color:#fff
  classDef locked fill:#27272a,stroke:#71717a,color:#d4d4d8

  subgraph E0["Foundation, epic #56 from #58 on"]
    I9["#9 npm workspace + API health"]
    I10["#10 Astro web worker + binding"]
    I11["#11 Drizzle, one migrations folder"]
    I12["#12 Module registry + architecture test"]
    I13["#13 CI: typecheck, tests, build"]
    I14["#14 Access JWT check"]
    I15["#15 MCP at /mcp with OAuth"]
    I36["#36 API on Wrangler 4"]
    I40["#40 Web forwards the Access JWT"]
    I41["#41 Dev bypass + actor mapping"]
    I42["#42 Workers Builds deploy prep"]
    I54["#54 ArchUnit architecture tests in CI"]
    I58["#58 Typed synchronous events"]
    I68["#68 Day boundary, 03:00 Dublin"]
    I104["#104 scheduled() handler"]
    I92["#92 Theme layer + shell"]
    I133["#133 Component kit"]
    I134["#134 Avatar trigger"]
    I157["#157 Workers AI binding + connector"]
  end

  subgraph B["Bridge, epic #130"]
    I135["#135 Bridge: Hermes at the centre"]
  end

  subgraph CR["Captain's Record, epic #131"]
    I137["#137 Rank ladders"]
    I138["#138 Hex-stat radar"]
    I139["#139 Power pips"]
    I140["#140 Habit to stat flow"]
    I141["#141 Radar on the Bridge"]
  end

  subgraph K["Kitchen, epic #6"]
    I16["#16 Recipe type + tag enums"]
    I17["#17 Kitchen schema + migration"]
    I18["#18 Create recipe + duplicate check"]
    I19["#19 Update + archive recipes"]
    I20["#20 FTS5 search"]
    I21["#21 Kitchen HTTP routes"]
    I22["#22 Kitchen MCP tools"]
    I23["#23 Photo upload via one-time URL"]
    I24["#24 Image route with resizing"]
    I25["#25 Menu page"]
    I26["#26 Recipe page + photo"]
    I146["#146 Ingredients table"]
    I147["#147 Steps + actions"]
    I148["#148 Replicator node"]
  end

  subgraph J["Cron jobs, epic #57"]
    I59["#59 Job kinds"]
    I60["#60 Jobs schema"]
    I61["#61 Register + archive jobs"]
    I62["#62 Record job runs"]
    I63["#63 Jobs MCP tools"]
    I64["#64 Jobs HTTP routes"]
    I65["#65 Tasks node"]
    I66["#66 Tasks page timeline"]
    I67["#67 Instagram approval (placeholder)"]
  end

  subgraph CK["Check-ins, epic #132"]
    I69["#69 Check-ins schema"]
    I70["#70 Submit a check-in"]
    I71["#71 submit_checkin MCP tool"]
    I72["#72 Check-in HTTP routes"]
    I73["#73 Evening Log: last night"]
    I74["#74 Evening Log node"]
    I144["#144 30-night strip"]
    I145["#145 Habits ticked"]
  end

  subgraph ID["Ideas, epic #77"]
    I78["#78 Ideas schema"]
    I79["#79 Capture ideas"]
    I80["#80 Triage + archive ideas"]
    I81["#81 FTS5 search"]
    I82["#82 Ideas MCP tools"]
    I83["#83 Ideas HTTP routes"]
    I84["#84 Star map"]
    I85["#85 Idea inspector"]
    I86["#86 Capture in the browser"]
    I87["#87 Ideas widget"]
    I88["#88 LLM embeddings (later)"]
  end

  subgraph W["Watchtower, epic #102"]
    I105["#105 Check kinds + status enum"]
    I106["#106 Targets schema"]
    I107["#107 UptimeRobot connector"]
    I108["#108 Sync monitors into targets"]
    I109["#109 Mute targets"]
    I110["#110 Telegram alerts + history"]
    I111["#111 Watchtower MCP tools"]
    I112["#112 Watchtower HTTP routes"]
    I113["#113 Systems strip"]
    I136["#136 Header fault pill"]
    I149["#149 Wiring diagram"]
    I150["#150 30-day uptime"]
  end

  subgraph H["Habits, epic #103"]
    I114["#114 Shared stat enum"]
    I115["#115 Habit + schedule kinds"]
    I116["#116 Habits schema"]
    I117["#117 Create + archive habits"]
    I118["#118 Tick + points"]
    I119["#119 Due today"]
    I120["#120 Tick event to character"]
    I121["#121 Check-in ticks listener"]
    I122["#122 Habits MCP tools"]
    I123["#123 Habits HTTP routes"]
    I124["#124 Today's routines"]
    I125["#125 Habit page + heatmap"]
    I126["#126 Manage habits"]
    I127["#127 Routines panel"]
    I142["#142 Year ring"]
    I143["#143 Summary cards"]
  end

  I9 --> I10 & I11 & I12 & I14 & I16
  I10 & I11 & I12 --> I13
  I10 & I14 --> I15
  I10 & I11 & I12 & I14 --> I36
  I10 & I14 --> I40 & I42
  I14 --> I41
  I13 & I17 --> I54
  I12 --> I58 & I68 & I104
  I11 & I16 --> I17
  I17 --> I18 --> I19
  I17 --> I20
  I18 & I19 & I20 & I14 --> I21
  I18 & I19 & I20 & I15 --> I22
  I17 & I15 --> I23 --> I24
  I21 & I10 --> I25
  I21 & I24 --> I26

  I12 --> I59
  I11 & I59 --> I60 --> I61 --> I62
  I61 & I62 & I15 --> I63
  I61 & I62 & I14 --> I64
  I64 & I10 --> I65 & I66
  I59 & I63 & I65 & I66 --> I67
  I11 --> I69
  I68 & I69 & I58 --> I70
  I70 & I15 --> I71
  I69 & I14 --> I72
  I72 & I10 --> I73 & I74

  I11 --> I78 --> I79 --> I80
  I78 --> I81
  I79 & I80 & I81 & I15 --> I82
  I79 & I80 & I81 & I14 --> I83
  I83 & I10 --> I84 & I85 & I86 & I87
  I79 --> I88

  I12 --> I105 & I107
  I11 & I105 --> I106
  I104 & I106 & I107 --> I108
  I106 --> I109
  I104 & I108 & I109 --> I110
  I108 & I109 & I15 --> I111
  I107 & I108 & I14 --> I112
  I112 & I10 --> I113

  I12 --> I114 & I115
  I11 & I114 & I115 --> I116 --> I117
  I117 & I68 --> I118
  I118 --> I119
  I118 & I58 --> I120
  I118 & I58 & I70 --> I121
  I117 & I118 & I119 & I15 --> I122
  I117 & I118 & I119 & I14 --> I123
  I123 & I10 --> I124 & I125 & I126 & I127

  I10 --> I92 --> I133 & I134
  I92 & I133 --> I135
  I133 --> I25 & I26 & I66 & I73 & I84 & I124
  I135 --> I65 & I74 & I113 & I127
  I26 --> I146
  I26 & I23 --> I147
  I135 & I21 --> I148
  I73 & I72 --> I144
  I73 & I121 & I123 --> I145
  I84 --> I85
  I92 & I133 & I112 --> I136
  I133 & I112 --> I149 --> I150
  I124 & I123 --> I142 & I143
  I92 & I133 --> I137 --> I138 & I139 & I140
  I123 --> I140
  I135 & I138 --> I141

  class I9,I10,I11,I12,I13,I14,I15,I16,I17,I36,I40,I42,I18,I20,I19,I22,I21,I92,I133,I25,I23,I24,I146 done
  %% class <ids> ready: no issue is startable now; an empty class statement breaks the graph
  class I41,I54,I58,I59,I68,I69,I78,I104,I105,I107,I114,I115,I157 decide
  class I26,I60,I61,I62,I63,I64,I65,I66,I67,I70,I71,I72,I73,I74,I79,I80,I81,I82,I83,I84,I85,I88,I106,I108,I109,I110,I111,I112,I113,I116,I117,I118,I119,I120,I121,I122,I123,I124,I127 locked
  class I134,I135,I136,I137,I138,I139,I140,I141,I142,I143,I144,I145,I147,I148,I149,I150 locked
  class I86,I87,I125,I126 design
```

## Waves

A wave is the set of issues whose dependencies are all in earlier waves, so the issues inside one
wave can run in parallel. This is dependency depth only, not a priority you have set. A task also
waits for the **Open:** items of the requirements it cites.

| Wave | Kitchen, foundation and shell | The other epics |
|---|---|---|
| 0 | #9 ✅, #157 | — |
| 1 | #10 ✅, #11 ✅, #12 ✅, #14 ✅, #16 ✅ | — |
| 2 | #13 ✅, #15 ✅, #17 ✅, #36 ✅, #40 ✅, #41, #42 ✅, #92 ✅ | #58, #59, #68, #69, #78, #104, #105, #107, #114, #115 |
| 3 | #18 ✅, #20 ✅, #23 ✅, #54, #72 ✅, #133 ✅, #134 | #60, #70, #79, #81, #106, #116 |
| 4 | #19 ✅, #24 ✅ | #61, #71, #73, #80, #88, #108, #109, #117, #135, #137 |
| 5 | #21 ✅, #22 ✅, #118 ✅ | #62, #74, #82, #83, #110, #111, #112, #138, #139, #144 |
| 6 | #25 ✅, #26 ✅, #148 | #63, #64, #84, #86, #87, #113, #119, #120, #121, #136, #141, #149 |
| 7 | #146 ✅, #147 | #65, #66, #85, #122, #123, #150 |
| 8 | — | #67, #124–#127, #140, #145 |
| 9 | — | #142, #143 |

**Critical path to the kitchen API:** #17 → #18 → #19 → #21 / #22, with the photo chain
#17 → #23 → #24 beside it. #18, #20 and #23 can start in parallel (KIT-005, KIT-008, KIT-011).

**Next decisions that unlock the most:** the **Open:** items of PLT-013 (#58, events: needed by
check-ins and habits), PLT-014 (#68, the day), PLT-015 (#104, cron: needed by the watchtower),
JOB-001, CHK-001, IDA-001, WTC-002, WTC-005/006, CHR-001 (the final stat set) and HAB-001/002. On
the page side, #92's **Decision needed** (THM-004, THM-008: the design already answers both) unlocks
the shell, and with it every widget task through #133.

**Parallel caution:** parallel PRs conflict in `package-lock.json` and shared files. Each branch
merges `main` in (no rebase, no force-push) before it is merged.

## Every issue

**#205** waits for #70 to merge: its own issue says to build it when the first module emits an event.
Each blocked issue below says "waits on #N" next to the blocker that unblocks it.

### Blockers filed on 2026-12-10

| # | Blocker | Blocks |
|---|---|---|
| 218 | Decide the dev bypass switch and the actor shape | #41 |
| 219 | Decide the architecture test library and extra rules | #54 |
| 220 | Settle the open items of JOB-001 | #59 |
| 221 | Settle the open items of IDA-001 | #78 |
| 222 | Decide the cron triggers and failure handling for PLT-015 | #104 |
| 223 | Settle the open item of WTC-006 | #105 |
| 224 | Settle the open items of WTC-002 and WTC-004 | #107 |
| 225 | Settle the open item of THM-005 | #135 |
| 226 | Settle the open items of CHR-003 and CHR-004 | #137 |
| 227 | Settle the open items of PLT-016 | #157 |
| 228 | Approve the factory build issues #179, #180, #184, #185, and commit ADR 0021 | #179, #180, #184, #185 |
| 229 | Write the requirement for the avatar menu trigger | #134 |

### Foundation (scaffold, then epic #56)

| # | Issue | Depends on | Built by | Decisions or requirements |
|---|---|---|---|---|
| 9 | Scaffold the npm workspace and the API worker with a health route | — | — | ✅ closed |
| 10 | Scaffold the Astro web worker with the service binding to the API | #9 | Claude Code | ✅ merged (#37): no SESSION/IMAGES bindings; Svelte installed only |
| 11 | Set up Drizzle (one shared migrations folder, ADR 0013) | #9 | Claude Code | ✅ merged (#38): no collector, no `d1-migrations/` |
| 12 | Add the module registry and the architecture test | #9 | Claude Code | ✅ merged (#35): routes only, tools left to #15 |
| 13 | Add GitHub Actions for typecheck, tests and build | #9 #10 #11 #12 | Claude Code | ✅ merged (#49): one check per job (typecheck, test, architecture, build, cloudflare-build); Node from `.nvmrc` |
| 14 | Validate the Cloudflare Access JWT on every API request | #9 | Claude Code | ✅ merged (#39): `CLOUDFLARE_ACCESS_TEAM_DOMAIN`, `CLOUDFLARE_ACCESS_AUD`; JWKS cached in `OAUTH_KV` |
| 15 | Serve the MCP server at /mcp with workers-oauth-provider | #10 #14 | Claude Code | ✅ merged (#46): optional `OAUTH_CONSENT_SECRET` remembers consent |
| 36 | Upgrade the API worker to Wrangler 4 | #10 #11 #12 #14 | Claude Code | ✅ merged (#47): vitest 5 with `@cloudflare/vitest-plugin` |
| 40 | Forward the Access JWT from the web worker to the API | #10 #14 | Claude Code | ✅ merged (#44): forwards only `Cf-Access-Jwt-Assertion` |
| 41 | Add the local dev bypass and actor mapping to the Access check | #14 | Claude Code / you | **open**: how the bypass is switched on; the `actor` shape; waits on #218 |
| 42 | Prepare the repository for Cloudflare Workers Builds deploys | #10 #14 | Claude Code | ✅ merged (#45): remote D1 migrations stay manual; real resource IDs in #48 |
| 54 | Write the architecture rules as ArchUnit tests and run them in CI | #13 #17 | Claude Code | **open**: library (`archunit` recommended), replace or keep dependency-cruiser, which extra rules; waits on #219 |
| 58 | Add typed synchronous events and listener registration | #12 | Claude Code | PLT-013 (open items) |
| 68 | Add the day-boundary helper for the 03:00 Europe/Dublin cutoff | #12 | Claude Code | PLT-014 (open items) |
| 104 | Run scheduled work from one scheduled() handler | #12 | Claude Code | PLT-015 (open items; `triggers.crons` needs your OK); waits on #222 |
| 92 | Build the theme layer with a Zora-style first theme (header, nav, footer) | #10 | Claude Code | ✅ THM-001–004, 006, 008; **open**: THM-004 and THM-008, which the design answers once a spec PR records them |
| 133 | Build the shared Zora component kit | #92 | Claude Code | ✅ THM-001, 006, 007; who writes the Hermes line (THM-005) |
| 134 | Add the avatar menu trigger to the header | #92 | Claude Code | no requirement yet; opens nothing (settings live in D1, changed through Hermes); waits on #229 |
| 157 | Add the Workers AI binding and a model connector | — | not set | PLT-016, ADR 0017 (open items: failed or used-up calls, what data may go to a model); waits on #227 |
| 212 | Move both workers from Wrangler to the Cloudflare CLI (`cf`) | — | not set | **needs your decision**: a new ADR superseding the Wrangler part of ADR 0002 ("npm and Wrangler only"); the owner's OK, since the move changes the bindings (CLAUDE.md); the guards for `cf` deploy and remote-migration commands must land first (criterion 5) |

### Kitchen (epic #6)

| # | Issue | Depends on | Built by | Decisions |
|---|---|---|---|---|
| 16 | Add the recipe type and recipe tag enums | #9 | Claude Code | ✅ merged (#34), kebab-case values; tags: bbq, meat, sweet, slovak, sunday dish, saturday dish, friday dish, wednesday dish (extendable); type order = menu order |
| 17 | Add the kitchen schema and its first migration | #11 #16 | Claude Code | ✅ merged (#50), KIT-003, KIT-004; text UUID id; `amount` optional number ("to taste" goes in `note`); `steps` as `string[]`; `servings` optional |
| 18 | Create recipes with a duplicate check that ignores case and accents | #17 | Hermes | ✅ merged (#153), an archived recipe does not block the same name (same-name variants will exist later) |
| 19 | Update and archive recipes | #18 | Hermes | ✅ merged (#155), unarchive allowed; unarchiving runs the duplicate check and may take a new variant label |
| 20 | Search recipes with FTS5, ignoring accents | #17 | Hermes | ✅ merged (#154), SQL triggers |
| 21 | Add the kitchen HTTP routes | #14 #18 #19 #20 | Hermes | ✅ paths as proposed; unarchive path proposed in the PR |
| 22 | Add the kitchen MCP tools | #15 #18 #19 #20 | Hermes | ✅ merged (#156), none listed |
| 23 | Upload recipe photos through a one-time URL into R2 | #15 #17 | Claude Code / you | ✅ 20 MB; jpeg, png, webp; tokens in a D1 table |
| 24 | Serve recipe images at /img/<key> with resizing | #23 | Hermes | ✅ 320, 640, 960, 1280 |
| 25 | Show the menu page grouped by dish type | #21 #133 | Hermes | ✅ design `replicator-menu.html`; photo per dish, the "cooked again" star, phone layout |
| 26 | Show the recipe page with every field (frame and photo panel) | #21 #24 #133 | Hermes | design `replicator-recipe.html`; the "cooked 4 times" line needs a cooked count |
| 146 | Show the recipe's ingredients table | #26 | Claude Code | ✅ delivered in the PR that closes it; KIT-017; drop the "mass total" footer |
| 147 | Show the recipe's steps with add-photo and archive actions | #26 #23 | Claude Code | KIT-014, KIT-007, KIT-011; adding a photo from the browser has no requirement |
| 148 | Show the Replicator node on the Bridge | #135 #21 | Claude Code | no kitchen widget requirement yet |

### Cron jobs: the Tasks page (epic #57)

Every task is built by Claude Code (owner, 2026-11-28).

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 59 | Add the job kind interface with a basic kind | JOB-001 | #12; waits on #220 |
| 60 | Add the jobs schema and its first migration | JOB-002 | #11 #59 |
| 61 | Register, archive and unarchive jobs | JOB-003, JOB-004 | #60 |
| 62 | Record job runs idempotently | JOB-005 | #61 |
| 63 | Add the jobs MCP tools | JOB-006 | #61 #62 #15 |
| 64 | Add the jobs HTTP routes | JOB-007 | #61 #62 #14 |
| 65 | Show the jobs dashboard widget: the Tasks node on the Bridge | JOB-008 | #64 #135 |
| 66 | Show the Tasks page with each job's 14-day run timeline | JOB-009 (one page for all jobs, and no missed runs: decisions needed) | #64 #133 |
| 67 | Review and approve Instagram posts (placeholder; Hermes refines it) | JOB-010 | #59 #63 #65 #66 |

### Nightly check-ins: the Evening Log (epic #132)

Split from #57 on 2026-11-29. Every task is built by Claude Code.

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 69 | Add the check-ins schema and its first migration | CHK-001 | #11 |
| 70 ✅ | Submit a nightly check-in | CHK-002, CHK-003, CHK-004 | #68 #69 #58 |
| 71 | Add the submit_checkin MCP tool | CHK-005 | #70 #15 |
| 72 | Add read-only check-in HTTP routes for the owner | CHK-006 | #69 #14 |
| 73 | Show the Evening Log with last night's check-in (page frame) | CHK-007 | #72 #133 |
| 74 | Show the check-ins dashboard widget: the Evening Log node on the Bridge | CHK-008 | #72 #135 |
| 144 | Show the 30-night check-in strip | CHK-007, CHK-003 | #73 #72 |
| 145 | Show the habits ticked by last night's check-in (no route lists them yet) | CHK-004, HAB-012 | #73 #121 #123 |

### Meetup ideas backlog (epic #77)

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 78 | Add the ideas schema and its first migration | IDA-001 | #11; waits on #221 |
| 79 | Capture ideas idempotently | IDA-002 | #78 |
| 80 | Update, triage and archive ideas | IDA-003, IDA-004 | #79 |
| 81 | Search ideas with FTS5, ignoring accents | IDA-005 | #78 |
| 82 | Add the ideas MCP tools | IDA-006 | #79 #80 #81 #15 |
| 83 | Add the ideas HTTP routes | IDA-007 | #79 #80 #81 #14 |
| 84 | Show the ideas as a star map (page frame; map now or later: decision needed) | IDA-008 | #83 #133 |
| 85 | Show the idea inspector with triage controls | IDA-009 | #84 #83 |
| 86 | Capture and edit ideas in the browser (design pending) | IDA-010 | #83 #10 |
| 87 | Show the ideas dashboard widget (design pending) | IDA-011 | #83 #10 |
| 88 | Embed ideas with an LLM for similarity and a node view (later stage) | IDA-012 | #79 |

### Uptime Watchtower (epic #102)

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 105 | Add the watchtower check kinds and the target status enum | WTC-005, WTC-006 | #12; waits on #223 |
| 106 | Add the watchtower targets schema and its first migration | WTC-001 | #11 #105 |
| 107 | Add the swappable UptimeRobot connector | WTC-002, WTC-004 | #12; waits on #224 |
| 108 | Sync UptimeRobot monitors into targets on a schedule | WTC-003 | #104 #106 #107 |
| 109 | Mute and unmute watchtower targets | WTC-008 | #106 |
| 110 | Alert through Telegram when a target stays down, and keep the alert history | WTC-007, WTC-009 | #104 #108 #109 |
| 111 | Add the watchtower MCP tools | WTC-010 | #108 #109 #15 |
| 112 | Add the watchtower HTTP routes | WTC-011 | #107 #108 #14 |
| 113 | Show the watchtower dashboard widget: the Systems strip on the Bridge | WTC-012 | #112 #135 |
| 136 | Show the fault count in the header | WTC-006, WTC-011 (no requirement for the pill yet) | #92 #133 #112 |
| 149 | Show the Systems page with the wiring diagram (page frame) | WTC-006, WTC-011 (no page requirement; where the topology comes from) | #133 #112 |
| 150 | Show 30-day uptime per target | WTC-004, WTC-011 | #149 |

### Habits (epic #103)

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 114 | Add the shared character stat enum | CHR-001 | #12 |
| 115 | Add the habit kinds and the schedule kinds | HAB-001, HAB-002 | #12 |
| 116 | Add the habits schema and its first migration | HAB-003, HAB-004 | #11 #114 #115 |
| 117 | Create, update and archive habits | HAB-005, HAB-006 | #116 |
| 118 | Tick habits and work out the points per stat | HAB-007, HAB-008, HAB-010 | #117 #68 |
| 119 | Work out which habits are due today | HAB-009 | #118 |
| 120 | Send each tick to the character through an event | HAB-011 | #118 #58 |
| 121 | Apply the habit ticks carried by a check-in | HAB-012 | #118 #58 #70 |
| 122 | Add the habits MCP tools | HAB-013 | #117 #118 #119 #15 |
| 123 | Add the habits HTTP routes | HAB-014 | #117 #118 #119 #14 |
| 124 | Show today's habits with tick controls (page frame) | HAB-015 | #123 #133 |
| 125 | Show each habit's page with its heatmap (design pending) | HAB-016 | #123 #10 |
| 126 | Manage habits in the browser (entry point designed, board design pending) | HAB-017 | #123 #10 |
| 127 | Show the habits dashboard widget: the Routines panel on the Bridge | HAB-018 | #123 #135 |
| 142 | Show the year ring of points per stat on Routines | CHR-007 (the spec places it on the character page) | #124 #123 |
| 143 | Show the Routines summary cards (the streak card was dropped) | HAB-010 (no requirement for the cards yet) | #124 #123 |

### Bridge, the home page (epic #130)

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 135 | Show the Bridge with Hermes at the centre (orb, nodes, greeting) | THM-005, THM-007, PLT-010 | #92 #133; waits on #225 |

The module widgets on the Bridge stay in their page's epic: #127, #141, #74, #148, #113, #65 (and
#87, which has no node in the design yet).

### Captain's Record (epic #131)

The character module's own data and API are not filed yet (#30, queued); every task below also
waits for them.

| # | Issue | Implements | Depends on |
|---|---|---|---|
| 137 | Show the rank ladders on the Captain's Record (page frame) | CHR-001, CHR-003, CHR-004 | #92 #133; waits on #226 |
| 138 | Show the hex-stat radar with the 30-day overlay | CHR-001, THM-007 | #137 |
| 139 | Show today's power pips per system | CHR-005 | #137 |
| 140 | Show how habits flow into stats | CHR-002 | #137 #123 |
| 141 | Show the Captain's Record radar on the Bridge | CHR-005 (the spec says pips, the design a radar) | #135 #138 |

### The original module tickets

| # | Ticket | Now |
|---|---|---|
| 1 | Cron pipelines: Instagram, Confluence backup, nightly check-ins | closed, superseded by epic #57 (and #132, split from it) |
| 3 | Meetup problem survey and architecture pipeline | closed, superseded by epic #77 |
| 2 | Uptime Watchtower | closed, superseded by epic #102 |
| 5 | Personal habit tracker | closed, superseded by epic #103 (no streaks, context §5.2) |
| 4 | Portfolio redesign | **blocked by the portfolio itself**: its own worker must first accept new projects and info, then command-center pushes data out to it. No status endpoint here; the portfolio reads UptimeRobot directly (5-minute refresh) |

### Factory (epic #100, `docs/specs/factory.md`)

How the software factory works, not app features. No dependencies on the module issues. The
factory's own automation is set by ADR 0020 and ADR 0021: CI keeps only the roadmap's status view,
and the agents write the rest of the public docs.

| # | Issue | Delivers | State |
|---|---|---|---|
| 52 | Add a learning loop to the agent factory | Lessons in every PR, `/retro`, `factory-steward` (ADR 0014) | ✅ merged (#53) |
| 75 | Stop hook reports passing tests as failures (lesson) | the stop hook runs Vitest once, in the session's checkout | ✅ closed (#76) |
| 89 | Complete spec-driven development with living module specs | `docs/specs/`, `spec-writer`, CI traceability (ADR 0015) | ✅ merged (#90) |
| 94 | Keep the public docs current and conform the factory to its spec | README, `docs/guide/`, FAC-001–008 | ✅ merged (#95) |
| 101 | Owner conventions saved only to local memory never reach the factory (lesson) | the breakdown method in `.claude`; a rule against memory-only decisions | **waits for your approval** (`status:ready`) |
| 179 | Generate the roadmap state view from the issues | CI script | waits on #228 |
| 180 | Documenter writes the README list and the roadmap prose | documenter scope | waits on #228 |
| 184 | One script gathers a ticket for every agent | CI script | waits on #228 |
| 185 | Check the PR body structure in CI | CI check | waits on #228 |
| 181, 182 | Decision sheets and the 48-hour default | FAC-010, FAC-011 (retired) | closed, not planned |
| 183 | Auto-merge implementation PRs that meet the spec gate | FAC-012 (ADR 0022) | not approved yet |
| 186 | Set status labels from pull request events | FAC-013 AC3 (ADR 0022) | not approved yet |

### Ideas, not decided

| # | Idea | Leans on |
|---|---|---|
| 7 | Share the recipe menu with guests | the kitchen epic #6 |
| 28 | Dawarich location history as a location module | epic #98 (Travel) |
| 29 | The app's own roadmap as a tech tree from GitHub issues | this page's data and the "blocked by" links |
| 30 | A character skill tree tied to goals across modules | habits (epic #103), events from the other modules, `character.md` |
| 31 | Strava activities as a fitness connector | epic #98 (Travel) |
| 32 | Garmin health data as a fitness connector | epic #98 (Travel) |
| 198 | Pick each habit's icon in an icon picker | #126 (manage habits, not yet started) and the HAB-003 icon item; needs a requirement before `status:ready` |
| 199 | Show the daily points target and estimated closing on Routines | #124 (today's habits, not yet started); out of scope for epic #103 until after some use (owner, 2026-12-05) |
| 209 | Ideas connectors: Meetup, Luma, LinkedIn and newsletter aggregation | IDA-013 and IDA-014 (proposed, not accepted); LinkedIn API access and what newsletter aggregation means are still open |

## UI design

The theme is decided (ADR 0016: swappable themes, a Zora-style first theme; `theme.md`), and #92
builds the theme layer (depends on #10 ✅). The page designs exist: made in Google Stitch and
exported on 2026-11-29 into `docs/design/zora/` (one HTML file and one screenshot per page, plus
the shared shell's measurements in its README). Each page is one epic and each widget one issue.
Every widget task builds on the shell (#92) and the component kit (#133), and names its panel in
the export. The export is a reference only: its CDN Tailwind, Google Fonts and remote images never
reach the app.

The designs go beyond the specs in places (for example the year ring on Routines, the one-page
Tasks timeline, the star map, the Systems wiring diagram). Each gap is a **Decision needed** in its
issue, settled in a spec PR before the issue starts. Still without a design: #86, #87, #125, #126.

## Deploys

Both workers are connected to Cloudflare Workers Builds and deploy on every push to `main`
(2026-11-28). The settings are in `docs/development.md`. The API (`command-center-api`) runs with its
real D1, R2 and KV bindings (#48). The web worker (`command-center`) runs at `app.culak.eu` behind
Access, with the `API` service binding. The API worker has `CLOUDFLARE_ACCESS_TEAM_DOMAIN` and
`CLOUDFLARE_ACCESS_AUD` as secrets. Still to do: the Access bypass for the Hermes paths (`/mcp`,
`/token`, `/register`, `/.well-known/oauth-*`, `/uploads/*`), needed before Hermes can connect.

## How the work is delivered

- **Now: parallel Claude Code sessions**, one per issue, each following `AGENTS.md` (own branch,
  own PR, the owner merges). An issue starts only when every issue blocking it is **merged** and its
  cited requirements have no **Open:** line. After each merge the graph is re-checked, and whatever
  unlocked gets its own session.
- **Hermes Kanban (ADR 0012) is paused.** On 2026-11-27 the workers failed with `API key not valid`,
  and Gemini's free tier (20 requests a day for the Flash models) cannot carry a pipeline run. The
  owner is waiting on this rather than paying for it now.
- **#13 provides the required check** that the Kanban `pr` card waits for.

## Keeping this page current

Update it when an issue closes, a new issue is filed, or a "Depends on" line changes. The issue
always wins over this page for the work, and the spec for the behaviour. An agent (the `documenter`
agent) writes this page, prose and tables alike (ADR 0021). CI refreshes only the status view, once
that view is built (FAC-015).

When every issue of a wave is closed, run `/retro <wave>` (ADR 0014): the factory learns from that
wave's PRs, and the run is recorded below.

### Retros

| Wave | Date | Lesson issues |
|---|---|---|
| — | — | none yet; the first retro covers waves 0–2 |
