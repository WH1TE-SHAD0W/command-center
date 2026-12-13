# Spec: theme

- **Module:** the web interface's theme layer (no API module of its own) · **Prefix:** `THM` · **Epic:** #56 (the theme layer #92, the component kit #133, the avatar trigger #134) and #130 (the Bridge: THM-005, THM-007)
- **Intent:** context.md §3 (dashboard), §6 (look) · **ADRs:** 0005, 0011, 0016

## Purpose
How the web interface looks and speaks. Every page renders through a swappable theme: its colours,
words, marks and frame come from the active theme, and modules only supply meaning. The first theme
is Star Trek Discovery in the style of Zora, the ship's intelligence: the app is the owner's ship,
the owner is the captain, and Hermes is the mind that knows them.

## Requirements

### THM-001 The interface renders through a swappable theme layer
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. A theme lives in its own folder under `web/src/themes/<theme>/` and supplies tokens (CSS
     variables), a lexicon (every UI string), glyphs (status and module marks) and a shell (the
     layout around every page).
  2. Every page and widget takes its colours, strings, marks and frame from the active theme.
  3. Theme fonts are self-hosted; a theme loads nothing from an external host (CLAUDE.md). The Zora
     theme uses Space Grotesk, Inter, JetBrains Mono and Exo 2, from `@fontsource` packages.
- **History:** 2026-11-30: the owner chose the fonts and how they are hosted (AC3).

### THM-002 Modules and the API return meaning, never display words or colours
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. API responses and widget props carry values such as `status: "fault"` or `points: 40`, never a
     display label or a colour.
  2. A check in CI fails when a raw colour or a user-visible string appears in a page or component
     outside a theme folder.

### THM-003 Adding or removing a theme touches no module
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. A second theme can be added as a new folder plus one registry entry, with no change under
     `api/src/` or in any page's data.
  2. Removing a theme that is not active leaves every page rendering.

### THM-004 The Zora-style theme is the first and default theme
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. It is the default theme.
  2. Its look: a near-black field, cyan for structure and nominal states, gold for "you are here"
     and highlights, red only for faults; circles, arcs, tick rings and pills instead of boxes; thin
     lines.
  3. The ship's intelligence is the owner's agent, Hermes (ADR 0006). The theme calls it **Zora**,
     including in the header.
- **History:** 2026-11-30: the owner named the ship's intelligence Zora in this theme (AC3).

### THM-005 Hermes is at the centre of the home page
- **Status:** implemented
- **Delivered by:** #135
- **Acceptance:**
  1. The home page centres on Hermes as the ship's intelligence, with the modules arranged around it.
  2. The home page still shows every module's widget, and anything in a fault state is visible
     without scrolling.
  3. Pages show no line from Hermes.
  4. The Bridge shows one fixed greeting in the slot above the centre, taken from the active theme's
     words. It is not a line from Hermes and does not change with the data.
  5. The Routines node shows today's done count over the due count, as "5/8" in the design. It
     reads the same data as the Routines widget (HAB-018 AC1). The other nodes show no count.
- **History:** 2026-12-13: the Routines node shows done/due, as in the design (owner). 2026-12-11: no line from Hermes for now (owner). 2026-11-30: until this is settled, pages show no line; the component takes the text
  as input and is hidden without it. 2026-12-13: which modules get a node, settled by default. 2026-12-13: a fixed greeting on the Bridge instead of an empty slot (owner); the wording comes from the theme.
- **Default:** the Bridge shows six nodes around Zora, in the design's positions: Routines, Captain's Record, Evening Log, Replicator, Systems and Tasks. A node opens its module's page when that page exists, and stays empty until the module's widget lands. Ideas has no node yet.

### THM-006 Holographic visuals are translated to a flat web page
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. Depth is shown with layering, translucency and thin geometry, not 3D scenes or head-tracked
     perspective.
  2. Motion (turning rings, Hermes's waveform) stops when the browser asks for reduced motion.
  3. Pages stay readable at phone width.

### THM-007 The home page is a grid of panels; each module page has its own design
- **Status:** accepted
- **Acceptance:**
  1. The home page is built from one widget per module (ADR 0011).
  2. Each module page has a design of its own on top of the theme (for example the character's
     hexagon radar, the habits year ring, the watchtower schematic), not the dashboard panels.

### THM-008 The theme speaks a starship's language
- **Status:** implemented
- **Delivered by:** #92
- **Acceptance:**
  1. Module names, states and alerts come from the theme's lexicon in starship terms, for example
     the bridge (home), alerts as yellow and red alert, and dates as a stardate next to the real
     date.
  2. A plain date and time stay available wherever a stardate is shown.
  3. The navigation terms are Bridge, Routines, Captain's Record, Evening Log, Replicator, Systems,
     Tasks and Star Chart, in that order. Only pages that exist are shown.
  4. The stardate is computed from the current UTC time as `1000 * (year + 377 - 2323 + f)`, where
     `f` is the elapsed fraction of the UTC year, with one decimal (2026-11-30 is about 80913).
     The real date and time in UTC stand next to it.
- **History:** 2026-11-30: the owner set the terms, the hidden pages and the stardate (AC3, AC4).

### THM-009 The active theme is chosen at runtime
- **Status:** accepted
- **Acceptance:**
  1. The Astro server renders the active theme on each request, so the page arrives themed with no
     flash.
  2. The choice is a setting stored in D1, changed through Hermes.
- **History:** 2026-12-11: the choice is a setting in D1, changed through Hermes (owner, 2026-11-29).
