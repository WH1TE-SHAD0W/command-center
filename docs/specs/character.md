# Spec: character

- **Module:** `character` (planned) · **Prefix:** `CHR` · **Epic:** #131 (the Captain's Record page; the module's own breakdown is still queued after habits, #30, #103)
- **Intent:** context.md §5.2 · **ADRs:** 0009, 0011

## Purpose
The owner is represented by a character, run like a starship they captain. Each stat is one of the
ship's systems, habits and other modules feed points into them, and a five-year mission sets the
long-term target. The character module owns stats, points, systems and the mission. It learns what
happened in other modules only through their events.

## Requirements

### CHR-001 The character has up to six stats, from one shared fixed list
- **Status:** implemented
- **Delivered by:** #114
- **Acceptance:**
  1. The character has at least one and at most six stats.
  2. A stat is never archived and never deleted; only habits are archived. The stats stay the same
     for the whole life of the app.
  3. The stats are one shared fixed English enum: a core enum file in `api/src/enums/` (ADR 0011
     rule 5) with exactly six values, `finance`, `physique`, `mind`, `craft`, `social` and
     `values`, that the habits module (HAB-004) and the character module both use, without either
     importing the other's files. Validation refuses any stat that is not in the list.
  4. The display names (finance / career, physique / strength, mind / intellect, craft /
     creativity, social / relationships, religion / values) and any translations come from the
     enum through the theme layer (THM-001, THM-002), not from the API.
  5. Each stat's point totals live in the character module's own table (the module is built later).
     Recalculating them from the habits events is a manual action of the character module, built
     later and not part of #103.
- **History:** 2026-12-05: the six stats are settled and the enum values chosen (the display pair
  left to the theme layer); stats are never archived, so the archive criterion and both Open items
  are removed; totals and manual recalculation noted. 2026-11-28: the stats became one shared fixed list (a core enum) that habits and
  character both use, because habits must name the stats they feed and the owner said the stats
  will not change out of nowhere (habits spec decision H1). AC3 and the second Open item added.

### CHR-002 Points reach stats through events, with weights per habit
- **Status:** accepted
- **Acceptance:**
  1. A habit feeds one or several stats, each with a weight set on that habit (context §5.2).
  2. The character module receives points through events from other modules (for habits,
     `habit.event`, HAB-011) and never imports their files (ADR 0011); the architecture test
     passes.
  3. A repeated event does not award the same points twice: the listener dedupes on the event's
     `event_id`. An untick arrives as an event with negative amounts and subtracts them.
- **History:** 2026-12-05: dedupe on `event_id` and negative amounts for an untick, from the habits
  decisions (HAB-011).

### CHR-003 Points level up stats
- **Status:** accepted
- **Acceptance:**
  1. Each stat has a level derived from its points.
- **Open:** the level curve (context §8). Suggested in the brainstorm: a named rank ladder per stat
  ending in a top rank.

### CHR-004 Each stat is a starship system the owner manages
- **Status:** accepted
- **Acceptance:**
  1. Every active stat maps to exactly one ship system, and the character page shows each system
     with its level.
  2. A system's condition reflects how the stat is being developed.
- **Open:**
  - The mapping of stats to systems (for example warp core, sensors, shields, communications).
  - Does neglect show (a system dims when its stat is not developed), or does a system only ever
    upgrade?

### CHR-005 Today's points are shown as power distributed across systems
- **Status:** accepted
- **Acceptance:**
  1. The character page and its dashboard widget show today's points split across the systems as
     power pips, filled in proportion to each stat's share of today's points.
  2. A day with no points shows every system unpowered, not an error.
- **Open:** can pips also be spent as research points in a skill tree (#30)?

### CHR-006 A five-year mission is the long-term goal target
- **Status:** accepted
- **Acceptance:**
  1. A mission has a start date and ends five years later; the character page shows how far into
     the mission the owner is.
  2. The mission holds goals, and each goal shows its progress.
  3. A mission and its goals are archived, never deleted (ADR 0009).
- **Open:**
  - What a goal is made of (stat levels, habit milestones, achievements in other modules), and how
    it relates to the skill tree (#30).
  - Who sets goals: the owner in the browser, Hermes through MCP, or both.
  - Is there one mission at a time, and what happens when it ends?

### CHR-007 The character page shows a heatmap per stat
- **Status:** accepted
- **Acceptance:**
  1. The character page shows a GitHub-style heatmap for each active stat, showing how much the
     stat was developed each day (context §5.2).
  2. The heatmaps are drawn in the frontend from the points already stored; no heatmap data is
     stored.
  3. A day with no points shows as empty, not as an error.
- **Open:** what a cell's shade reflects (the day's points, or the share of a daily maximum), and how
  far back a heatmap goes.
