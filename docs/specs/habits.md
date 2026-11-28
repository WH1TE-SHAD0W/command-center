# Spec: habits

- **Module:** `habits` · **Prefix:** `HAB` · **Epic:** #103 (supersedes #5)
- **Intent:** context.md §5.2, §5.3 · **ADRs:** 0006, 0007, 0009, 0011, 0016

## Purpose
The owner's habits, each feeding one or several of the character's stats with weights. A habit
has a kind (yes/no or counted) and a schedule that decides what is due today. The owner ticks
habits through Hermes over MCP on the phone or on a management board in the browser. Every tick
turns into points that reach the character module through an event. There are no streaks, nothing
is ever "missed", and nothing is ever deleted.

## Requirements

### HAB-001 Habit kinds are pluggable: yes/no, and counted with a target
- **Status:** accepted
- **Acceptance:**
  1. The kinds are exactly yes/no and counted. Each is an implementation of one interface in
     `kinds/habits/`, registered in a map and stored as `kind` plus a typed JSON `config`
     (ADR 0011 rule 4). Adding a kind is one new file plus one map entry.
  2. A counted habit's config holds a target (for example 8) and a unit (for example "glasses").
  3. A yes/no tick reports done or not done. A counted tick reports its count and whether the
     target was met.
  4. An unknown kind, or a config that does not match its kind, is refused with a field-level
     validation error.
- **Open:**
  - The limits: the smallest and largest target, the longest unit, and whether the unit is
    required.
  - Can a counted tick record a count above the target (completion is capped at 1 either way,
    HAB-010)?

### HAB-002 Schedule kinds are pluggable: every day, weekdays, N times a week, irregular
- **Status:** accepted
- **Acceptance:**
  1. The schedule kinds are exactly: every day; specific weekdays; N times a week; and irregular
     ("whenever it happens", for example a meetup). Each is an implementation of one interface,
     stored as a kind plus a typed JSON config, and adding a kind is one new file plus one map
     entry.
  2. Weeks start on Monday.
  3. A weekdays schedule holds weekdays; an N-times-a-week schedule holds N. An unknown schedule
     kind, or a config that does not match its kind, is refused with a field-level validation
     error.
  4. An irregular habit is never due, and every occurrence of it can be ticked and counts.
- **Open:**
  - Where the schedule kinds live (`kinds/habits/` next to the habit kinds, or a folder of their
    own).
  - The config limits: N's range (1 to 7?), and whether a weekdays schedule may hold all seven
    days.

### HAB-003 A habit holds every field the owner gives it
- **Status:** accepted
- **Acceptance:**
  1. A habit has an id, a name, an optional description, a kind plus config (HAB-001), a schedule
     plus config (HAB-002), stat weights (HAB-004), an icon, a manual sort order, `archived_at`,
     `created_at` and `updated_at` (which moves on every update).
  2. Duplicate names are allowed: two active habits may share a name, and the description tells
     them apart (for example "Writing" for a blog post and "Writing" for a newsletter).
  3. A habit round-trips through the database unchanged, including its configs and stat weights.
- **Open:**
  - The table names and the id type (KIT-003 uses a text UUID).
  - The longest name and description.
  - How the icon is chosen: a fixed glyph list from the theme layer (THM-001), or free text.
  - How the manual sort order is stored (an integer position, or another scheme).
  - Does an irregular habit's fixed points per occurrence (HAB-010) live in the schedule config or
    in a field of its own?

### HAB-004 A habit feeds one or several character stats, each with a weight
- **Status:** accepted
- **Acceptance:**
  1. A habit's stat weights name at least one stat, and every stat comes from the shared fixed
     list of stats (CHR-001) in `api/src/enums/`. The habits module never imports the character
     module's files (ADR 0011 rule 3), and the architecture test passes.
  2. Each stat appears at most once on a habit, and each has its own weight (for example a
     synthetic "Badminton match" feeds social and physique; a "Morning run" feeds physique and
     mental).
  3. A stat that is not in the list, a repeated stat or an empty set of weights is refused with a
     field-level validation error.
- **Open:** the weight's type and range (for example a whole number from 1 to 10, or a fraction
  that sums to 1 across the habit's stats).

### HAB-005 A habit can be created and updated
- **Status:** accepted
- **Acceptance:**
  1. Creating validates every field server-side (HAB-001 to HAB-004) and stores the habit.
  2. An update changes only the given fields, re-validates them, and moves `updated_at`.
  3. An unknown id is refused as not found.
- **Open:** when a habit's kind, schedule or weights change, do its past ticks keep the points they
  earned, or are they recalculated?

### HAB-006 A habit is archived, never deleted
- **Status:** accepted
- **Acceptance:**
  1. Archiving sets `archived_at`; archiving twice is harmless. Nothing is ever deleted, because
     past ticks and points reference the habit (ADR 0009).
  2. An archived habit is never due, is left out of today's list and of lists by default, and
     cannot be ticked. Getting it by id still returns it, marked archived.
  3. Its past ticks stay stored and still show on its habit page (HAB-016).
- **Open:** can a habit be unarchived?

### HAB-007 A tick is one row per habit per day, edited in place
- **Status:** accepted
- **Acceptance:**
  1. There is at most one tick per habit per day. Ticking a habit again on the same day updates
     that row in place and moves its `updated_at`; it never adds a second row.
  2. Unticking sets the tick's value to 0 (not done, or a count of 0). The row is never deleted
     (ADR 0009).
  3. A tick stores the habit's id, the day (`YYYY-MM-DD`), the kind's result (HAB-001 AC3), the
     points it earned per stat (HAB-010), `created_at` and `updated_at`.
  4. Any past day can be ticked, with no limit on how far back.
  5. Ticking an archived or unknown habit is refused.
- **Open:**
  - Is ticking a future day refused?
  - Does a tick carry an optional note?

### HAB-008 The day ends only at the 03:00 Europe/Dublin cutoff
- **Status:** accepted
- **Acceptance:**
  1. A tick with no day given belongs to the owner's day from PLT-014: a tick at 01:30 on
     2026-03-11 goes to day 2026-03-10.
  2. Submitting the nightly check-in does not close the day: a tick sent after that day's
     check-in, but before 03:00, still goes to that day.

### HAB-009 A schedule decides what is due today; nothing is ever missed
- **Status:** accepted
- **Acceptance:**
  1. Today's list holds every active habit due today, each with today's tick state (not ticked,
     done, or the count against the target), in manual sort order.
  2. An every-day habit is due every day; a weekdays habit is due on its weekdays.
  3. An irregular habit is never due.
  4. No habit is ever marked missed, and no streak is stored or shown (context §8).
- **Open:**
  - When is an N-times-a-week habit due: every day until it has N ticks that week, or another
    rule?
  - Does today's list also show habits that are not due today (irregular ones, a weekdays habit on
    another day), for example in a separate group, so they can be ticked?

### HAB-010 Every tick earns points per stat, with the same weekly maximum for every habit
- **Status:** accepted
- **Acceptance:**
  1. A tick's points for each stat are that stat's weight × completion. Completion is 1 for a
     done yes/no tick, 0 for an unticked one, and count ÷ target, capped at 1, for a counted tick.
  2. Points are scaled so that every scheduled habit can earn the same maximum per week: a tick of
     a three-times-a-week habit is worth 7/3 of a tick of an every-day habit with the same weight
     and completion.
  3. An irregular habit earns a fixed number of points per occurrence, set on the habit.
  4. Unticking (HAB-007 AC2) brings the tick's points to 0.
- **Open:**
  - The exact formula and rounding (whole points or decimals).
  - Do ticks beyond the schedule earn points (a fourth tick of a three-times-a-week habit, a tick
    of a weekdays habit on another day), and if so, how the weekly maximum still holds?
  - How an irregular habit's fixed points combine with its stat weights (split by weight, or the
    same fixed points to each stat).

### HAB-011 A tick reaches the character only through an event
- **Status:** accepted
- **Acceptance:**
  1. Creating, editing or unticking a tick makes the habits service dispatch an event (PLT-013)
     carrying the habit's id, the day and the tick's points per stat.
  2. With no listener registered, the tick still succeeds.
  3. The habits module never imports the character module's files, and the architecture test
     passes (ADR 0011 rule 3).
- **Open:**
  - The event name (`habit.ticked` proposed, as in ADR 0011 rule 7) and its exact payload.
  - How an edit or an untick reaches the character: the event carries the tick's current points
    for that habit and day, so the listener replaces rather than adds (CHR-002 AC3), or the event
    carries the difference.

### HAB-012 Ticks carried by a check-in are applied by a habits listener
- **Status:** accepted
- **Acceptance:**
  1. A habits listener for the check-in event (CHK-004) applies each tick it carries to the
     check-in's day, as HAB-007 and HAB-010 describe, and each applied tick dispatches the HAB-011
     event.
  2. A tick for an unknown or archived habit is skipped and recorded, and the check-in still
     succeeds.
  3. The listener only calls the habits service and imports only `events/` and the habits
     module's own files (PLT-013 AC4).
- **Open:**
  - How a check-in tick names its habit (the habit's id, or its name, which may not be unique,
    HAB-003 AC2).
  - Where a skipped tick is recorded (a stored row, or a log line that names only ids, never
    personal data).

### HAB-013 Hermes manages habits and ticks through MCP tools
- **Status:** accepted
- **Acceptance:**
  1. Hermes can list today's due habits with their tick state (HAB-009), tick or untick a habit on
     a given day (today by default), and create, update and archive a habit. Each tool only calls
     the habits service.
  2. Their input is validated with the same schemas as the HTTP routes (HAB-014).
  3. A refused tick or an invalid habit returns error text Hermes can relay.
- **Open:**
  - The tool names.
  - Can Hermes also list all habits (including irregular and archived ones) to find the one to
    tick?

### HAB-014 The habits module has HTTP routes for the browser
- **Status:** accepted
- **Acceptance:**
  1. Routes list today's habits, list and get habits, create, update and archive a habit, set its
     sort order, tick or untick a habit on a day, and read a habit's ticks over a date range.
     There is no `DELETE` route.
  2. Invalid input gets `400` with field errors, an unknown id `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
- **Open:** the paths (for example under `/api/habits`), and the longest date range one request may
  read.

### HAB-015 The browser shows today's habits with tick controls
- **Status:** accepted
- **Acceptance:**
  1. A page lists today's habits (HAB-009) and ticks, unticks or sets a count for each one.
  2. It renders through the theme layer (ADR 0016, THM-001) and gets only meaning from the API
     (THM-002).
- **Open:** the page's design (on hold until the UI design exists).

### HAB-016 Each habit has a page with its heatmap
- **Status:** accepted
- **Acceptance:**
  1. A habit's page shows a GitHub-style heatmap of its ticks per day, drawn in the frontend from
     the stored ticks. No heatmap data is stored.
  2. Days with no tick, or a tick of 0, show as empty, not as an error.
  3. It renders through the theme layer (THM-001).
- **Open:**
  - What else the page shows besides the heatmap.
  - What a cell's shade reflects (the tick's completion, or its points) and how far back the
    heatmap goes.
  - The page's design (on hold until the UI design exists).

### HAB-017 Habits are managed in the browser
- **Status:** accepted
- **Acceptance:**
  1. The owner can create, edit and archive a habit, with every field of HAB-003, and change the
     manual sort order.
  2. A refused input shows the server's field errors.
  3. It renders through the theme layer (THM-001).
- **Open:** the page's design (on hold until the UI design exists).

### HAB-018 The habits module has a dashboard widget
- **Status:** accepted
- **Acceptance:**
  1. The widget shows a summary of today's habits from the API, built only from the shared
     component library (ADR 0011 rule 8) and rendered through the theme layer.
  2. A failing widget shows an error card and does not break the home page.
- **Open:**
  - What the summary shows (for example how many of today's due habits are done).
  - The widget's design (on hold until the UI design exists).
