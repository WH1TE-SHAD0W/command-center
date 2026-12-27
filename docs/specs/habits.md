# Spec: habits

- **Module:** `habits` · **Prefix:** `HAB` · **Epic:** #103 (supersedes #5)
- **Intent:** context.md §5.2, §5.3 · **ADRs:** 0006, 0007, 0009, 0011, 0016

## Purpose
The owner's habits, each feeding one or several of the character's stats. A habit has a kind
(yes/no or counted) and a schedule that decides what is due. The owner ticks habits through Hermes
over MCP on the phone, or with one button in the browser. Every tick is an append-only event that
reaches the character module through an event. There are no streaks, nothing is ever "missed", and
nothing is ever deleted.

## Requirements

### HAB-001 Habit kinds are pluggable: yes/no, and counted with a target
- **Status:** implemented
- **Delivered by:** #115
- **Acceptance:**
  1. The kinds are exactly yes/no and counted. Each is an implementation of one interface in
     `kinds/habits/`, registered in a map and stored as `kind` plus a typed JSON `config`
     (ADR 0011 rule 4). Adding a kind is one new file plus one map entry.
  2. A counted habit's config holds a target (a whole number from 1 to 1000) and an optional unit
     (up to 24 characters, for example "glasses").
  3. A yes/no habit's completion for a day is the net sum of that day's event values (HAB-007)
     clamped to 0..1. A counted habit's count for a day is the sum of that day's event values, and
     its completion is count ÷ target, capped at 1. A count above the target is allowed and stored.
  4. An unknown kind, a target outside 1..1000, a unit over 24 characters, or a config that does
     not match its kind is refused with a field-level validation error.
- **History:** 2026-12-05: the limits settled as the owner's proposal-to-confirm (target 1 to 1000,
  unit up to 24 characters and optional; confirmed by the owner in the third round); a count
  above the target is allowed; completion rules written for events (HAB-007) instead of edited ticks.

### HAB-002 Schedule kinds are pluggable: every day, weekdays, N times in a rolling window
- **Status:** implemented
- **Delivered by:** #115
- **Acceptance:**
  1. The schedule kinds are exactly: every day; specific weekdays; and N times in a rolling window
     of 7 or 30 days. Each is an implementation of one interface in `kinds/habits/` (next to the
     habit kinds), stored as a kind plus a typed JSON config in the habit row, and adding a kind is
     one new file plus one map entry.
  2. A weekdays schedule holds one to seven weekdays (all seven are allowed). An N-in-window
     schedule holds a window (7 or 30) and N, from 1 up to the window length. An unknown schedule
     kind, a window other than 7 or 30, an N outside its range, or a config that does not match
     its kind is refused with a field-level validation error.
  3. The window is rolling, counted back from today (the owner's day, PLT-014); no week starts on
     any particular day.
  4. An every-day habit is due every day. A weekdays habit is due on its weekdays while not yet done
     that day. An N-in-window habit is due while its net event count in the trailing window,
     including today, is below N.
  5. There is no "irregular" schedule: something that happens whenever it happens is a goal (a
     character mission goal, CHR-006), not a habit.
- **History:** 2026-12-05: schedule kinds were "every day, weekdays, N times a week, irregular".
  "Irregular" was removed (it is a goal, CHR-006); "N times a week" became N times in a rolling
  window of 7 or 30 days; "weeks start Monday" was dropped because windows are rolling; the kinds
  live in `kinds/habits/`; all seven weekdays are allowed; N ranges from 1 to the window length.

### HAB-003 A habit holds every field the owner gives it
- **Status:** implemented
- **Delivered by:** #116, #117
- **Acceptance:**
  1. The `habits` table holds one habit per row, with an auto-increment integer id, a name (1 to 80
     characters), an optional description (up to 500 characters), a kind plus config (HAB-001), a
     schedule plus config (HAB-002), an XP equation (HAB-004), an icon (null until the picker
     exists), a sort position (an integer, lower first), `archived_at`, `created_at` and
     `updated_at` (which moves on every update).
  2. Duplicate names are allowed: two active habits may share a name, and the description tells
     them apart.
  3. A habit round-trips through the database unchanged, including its configs and XP equation. A
     name or description over its limit is refused with a field-level validation error.
  4. The icon is chosen later with an icon picker (#198). Until then it is empty (null) and
     creating or updating a habit does not set it.
- **History:** 2026-12-05 (second round): the icon is null until the picker (#198) exists; the
  Open item is removed. 2026-12-05: table `habits`, integer auto-increment id, name max 80, description max
  500, sort position as an integer, the schedule lives in the habit row, the icon is optional and
  picked later (#198); the Open items on table name, id type, limits and sort order are settled.
  The irregular habit's fixed points no longer exist.

### HAB-004 A habit feeds one or several character stats through an XP equation
- **Status:** implemented
- **Delivered by:** #116, #117
- **Acceptance:**
  1. A habit's XP equation is a JSON array of `{ stat, weight }` with at least one entry. Every
     stat comes from the shared fixed enum of stats (CHR-001) in `api/src/enums/`. The habits
     module never imports the character module's files (ADR 0011 rule 3), and the architecture
     test passes.
  2. Each stat appears at most once on a habit, and each entry has its own weight. The weight is a
     multiplier and defaults to 1 when not given.
  3. A stat that is not in the enum, a repeated stat, an empty equation or a weight that is not
     positive or is above 100 is refused with a field-level validation error.
- **History:** 2026-12-05 (second round): a weight is positive and at most 100; the Open item is
  removed. 2026-12-05: the weights became an "XP equation" JSON array with a multiplier
  defaulting to 1 (the owner said the weight stays 1 for now); at least one stat, each stat at
  most once, stats from the shared enum.

### HAB-005 A habit can be created and updated
- **Status:** accepted
- **Acceptance:**
  1. Creating validates every field server-side (HAB-001 to HAB-004, HAB-010) and stores the habit.
  2. An update changes only the given fields, re-validates them, and moves `updated_at`.
  3. An unknown id is refused as not found.
  4. Changing a habit's kind, schedule or XP equation never changes the points of events already
     stored, because each event keeps a snapshot of its amounts (HAB-007).
  5. Creating and updating also work through MCP (HAB-013) without the frontend.
- **History:** 2026-12-05: the Open item (past ticks keep their points or are recalculated) is
  settled: they keep them, through the event's snapshot.

### HAB-006 A habit is archived, never deleted or unarchived
- **Status:** accepted
- **Acceptance:**
  1. Archiving sets `archived_at`; archiving twice is harmless. Nothing is ever deleted, because
     past events and points reference the habit (ADR 0009).
  2. An archived habit is not shown as actively practised, is left out of today's list and of
     lists by default (HAB-013's `list_habits` includes it, marked archived), and cannot be
     ticked. Getting it by id still returns it, marked archived.
  3. Its past events stay stored, its points stay, and they still show on its habit page (HAB-016).
  4. A habit is never unarchived: there is no route or tool for it. To bring one back, the owner
     creates a new habit.
- **History:** 2026-12-05: the Open item is settled: archived habits are never unarchived; ticking
  is refused and points stay (context §5.2).

### HAB-007 A tick is an append-only event
- **Status:** accepted
- **Acceptance:**
  1. A tick is one row in the `events` table, and each event belongs to one habit. Events are only
     added; nothing is edited or deleted (ADR 0009).
  2. An event stores an integer id, `habit_id`, the datetime it happened, a signed integer value,
     the stat amounts as a JSON snapshot taken when it was recorded (`[{ stat, amount }]`, decimals,
     HAB-010), an optional `external_id` (a nullable text column with a unique index, AC8), and
     `created_at`. Later edits of the habit never change an old event's amounts.
  3. Unticking is a new event with a negative value. A yes/no habit's completion for a day is the
     net sum of that day's values clamped to 0..1. A counted habit's tick is +1 and its untick is
     -1; the day's count is the sum.
  4. An event belongs to the owner's day derived from its datetime with the 03:00 Europe/Dublin
     cutoff (PLT-014, HAB-008). Any past day can be ticked, with no limit on how far back.
  5. A future day is refused, by the Zod schema and again on the server.
  6. Ticking an archived or unknown habit is refused.
  7. A tick has no note: the daily log and the check-in hold it.
  8. The tick and log routes and tools take an optional `external_id`. A retry with the same
     `external_id` stores nothing new and returns the original event (context §6).
  9. The event's time is a full datetime, also for a backfilled tick. The owner's day is derived
     from it (PLT-014, HAB-008).
- **Default:** the input field is `externalId`, like `occurredAt`; it is 1 to 200 characters after
  trimming, as for check-ins (CHK-002). It is unique across all habits. A retry is the same id with
  the same habit and value: it returns the original event (over HTTP with `201`, like the first
  time), even if the habit was archived in between. The same id with another habit or value is
  refused as invalid input, so no tick is lost unnoticed.
- **History:** 2026-12-27: `external_id` is a column on the events table (owner); the field name, the
  length and the retry rules above are settled by default.
  2026-12-05 (third round): the event time is a full datetime, backfills included;
  the Open is removed. 2026-12-05: replaces "one row per habit per day, edited in place". Events are
  append-only, an untick is a negative event, future days are refused, no note, `external_id` for
  retries. The Open items on future days and notes are settled.

### HAB-008 The day ends only at the 03:00 Europe/Dublin cutoff
- **Status:** implemented
- **Delivered by:** #118
- **Acceptance:**
  1. A tick with no day given belongs to the owner's day from PLT-014: a tick at 01:30 on
     2026-03-11 goes to day 2026-03-10.
  2. Submitting the nightly check-in does not close the day: a tick sent after that day's
     check-in, but before 03:00, still goes to that day.

### HAB-009 Today's list shows every active habit; nothing is ever missed
- **Status:** implemented
- **Delivered by:** #119
- **Acceptance:**
  1. Today's list holds every active habit, with no separate group, each with its tick state (not
     ticked, done, or the count against the target), its due flag (HAB-002 AC4) and its manual
     order. Archived habits are not in it.
  2. No habit is ever marked missed, and no streak is stored or shown (context §8).
- **History:** 2026-12-05: the list shows every active habit with a due flag instead of only due
  ones, so the two Open items (N-per-week due rule, groups) are settled by HAB-002 AC4 and this
  requirement. The irregular rule is gone with the irregular schedule.

### HAB-010 Every event earns decimal points per stat, through a swappable calculation
- **Status:** implemented
- **Delivered by:** #118
- **Acceptance:**
  1. The points calculation sits behind one interface in `kinds/habits/` (ADR 0011 rule 4), so the
     formula can be replaced after real use without touching the rest of the module.
  2. For now an event's points for a stat are that stat's weight (HAB-004) and nothing else. A
     habit carries no rarity, difficulty or importance. The formula is expected to change after
     usage feedback and more research, which the interface allows.
  3. A tick beyond the schedule (for example a fourth tick of a three-times-in-7-days habit) still
     earns points.
  4. Points are stored as decimals in the event's amounts snapshot (HAB-007) and rounded only when
     displayed. An untick's amounts are negative.
  5. There is no weekly-maximum scaling (7/N) and no fixed points.
- **History:** 2026-12-05 (second round): rarity, difficulty and importance dropped; the formula
  is the weight only for now, behind the swappable interface; the Open item is removed.
  2026-12-05: the 7/N weekly-maximum scaling and the irregular habit's fixed points
  were dropped; points are decimals, rounded on display; ticks beyond the schedule earn points; the
  calculation moves behind an interface; rarity, difficulty and importance added. Open items on
  rounding and beyond-schedule ticks are settled; the formula's numbers are still open.

### HAB-011 An event reaches the character only through an event dispatch
- **Status:** accepted
- **Acceptance:**
  1. Recording an event makes the habits service dispatch `habit.event` (PLT-013), once per
     event, with `{ event_id, habit_id, occurred_at, amounts: [{ stat, amount }] }`, where
     `occurred_at` is the event's full datetime and the owner's day is derived from it (PLT-014). An untick carries
     negative amounts. The character listener dedupes on `event_id` (CHR-002 AC3).
  2. With no listener registered, or a listener that fails (PLT-013 AC5), the tick still succeeds.
  3. A retry with the same `external_id` (HAB-007 AC8) does not dispatch again.
  4. The habits module never imports the character module's files, and the architecture test
     passes (ADR 0011 rule 3).
- **History:** 2026-12-05 (third round): the payload's time field is the full datetime
  `occurred_at`; the Open is removed. 2026-12-05: the event is `habit.event`, one per event with the stat amounts, instead
  of `habit.ticked` carrying current points; edits no longer exist, so the replace-or-difference
  question is settled.

### HAB-012 Check-ins no longer carry habit ticks
- **Status:** retired
- **Acceptance:**
  1. (retired) This requirement had a habits listener apply the ticks carried by a check-in.
- **History:** 2026-12-05: retired. Hermes ticks habits through the MCP tools (HAB-013) and the
  check-in flow lives in Hermes; a check-in no longer carries ticks (CHK-001, CHK-002, CHK-004).
  Issue #121 is obsolete.

### HAB-013 Hermes manages habits and ticks through MCP tools
- **Status:** accepted
- **Acceptance:**
  1. The tools are `list_habits` (all habits, including archived ones), `create_habit`,
     `update_habit`, `archive_habit` and `log_habit_event`. `log_habit_event` takes a signed value
     (it replaces separate tick and untick tools), defaults to today, and accepts an optional day
     or datetime and an optional `external_id`. Each tool only calls the habits service.
  2. Their input is validated with the same schemas as the HTTP routes (HAB-014).
  3. A refused tick or an invalid habit returns error text Hermes can relay.
- **History:** 2026-12-05: tool names settled, `list_habits` returns everything, one signed log
  tool replaces tick and untick, `external_id` for retries (retries are Hermes's concern).

### HAB-014 The habits module has RESTful HTTP routes for the browser
- **Status:** implemented
- **Delivered by:** #123
- **Acceptance:**
  1. The routes are: `GET /api/habits` and `POST /api/habits`; `GET /api/habits/:id` and
     `PATCH /api/habits/:id`; `POST /api/habits/:id/archive`; `GET /api/habits/today`;
     `PUT /api/habits/order`; `POST /api/habits/:id/events` (log an event) and
     `GET /api/habits/:id/events` (read a date range). There is no `DELETE` route.
  2. One request reads at most 366 days of events; a longer range gets `400`.
  3. Invalid input gets `400` with field errors, an unknown id `404`.
  4. Every route is behind the Access check (PLT-002); without it, `401`.
- **Default:** bodies are JSON; a created habit or a logged event answers `201`, other successes `200`; a path id that is not a positive integer is `400` (field `id`); a tick or untick of an archived habit is `409`; `GET /api/habits` lists active habits only (an archived one is read by id); `PUT /api/habits/order` takes `{ "ids": [...] }` listing every active habit exactly once, which sets the sort positions in that order (anything else is `400`); `GET /api/habits/:id/events` takes `?from=&to=` as owner's days (`YYYY-MM-DD`), both required and inclusive, `to` before `from` is `400`, and lists events oldest first; `GET /api/habits/today` answers `{ day, habits }`.
- **History:** 2026-12-05: paths and the 366-day range limit settled. 2026-12-13: settled by default, the bodies, status codes, order and range shapes (see Default).

### HAB-015 The browser shows today's habits with tick controls (the Routines page)
- **Status:** implemented
- **Delivered by:** #124
- **Acceptance:**
  1. The Routines page lists today's habits (HAB-009) and ticks or unticks each one with one
     button click; a counted habit adds or removes one.
  2. It renders through the theme layer (ADR 0016, THM-001) and gets only meaning from the API
     (THM-002).
- **Note:** the design exists (Stitch). The daily points target and "est. closing" shown on it are
  out of scope for now (a follow-up issue is to be filed). With the widget (HAB-018), the year ring
  (HAB-019) and the cards (HAB-020), this page is the browser scope of epic #103.
  3. No "New routine" button, daily points target or "est. closing" is shown for now.
- **History:** 2026-12-11: the "New routine" button waits for habit management.

### HAB-016 Each habit has a page with its heatmap and all its settings
- **Status:** accepted
- **Deferred:** not part of epic #103 for now; it moves to a follow-up (#125). Hermes manages
  habits meanwhile.
- **Acceptance:**
  1. A habit's page shows a GitHub-style heatmap of the last 90 days, drawn in the frontend from
     the stored events. The shade of a day's cell is that day's points. No heatmap data is stored.
  2. Days with no events, or net zero points, show as empty, not as an error.
  3. The page shows all of the habit's settings (HAB-003). Editing them lives in Hermes's tools
     for now (HAB-017).
  4. It renders through the theme layer (THM-001).
- **Open:** the page's design: it is not designed in Stitch yet (follow-up, made with the
  `tasteofux` skill, reusing the repo's components, themes and styles structure, #125).
- **History:** 2026-12-05: shade is the day's points, range 90 days, the page shows all settings.
  2026-12-05 (second round): deferred to a follow-up, #125 leaves epic #103; the requirement stays
  accepted.

### HAB-017 Habits are managed in the browser
- **Status:** accepted
- **Deferred:** not part of epic #103 for now; it moves to a follow-up (#126). Hermes manages
  habits meanwhile (HAB-013).
- **Acceptance:**
  1. The owner can create, edit and archive a habit, with every field of HAB-003, and change the
     manual sort order.
  2. A refused input shows the server's field errors.
  3. It renders through the theme layer (THM-001).
- **Open:** the page's design (not made yet; it will be made first with Stitch through the
  `tasteofux` skill, reusing the repo's components, themes and styles structure).
- **History:** 2026-12-05 (second round): deferred to a follow-up, #126 leaves epic #103; the
  requirement stays accepted.

### HAB-018 The habits module has a dashboard widget
- **Status:** implemented
- **Delivered by:** #127
- **Acceptance:**
  1. The widget shows how many of today's due habits are done, plus the list of today's due habits,
     from the API, built only from the shared component library (ADR 0011 rule 8) and rendered
     through the theme layer.
  2. A failing widget shows an error card and does not break the home page.
- **Default:** the list holds the habits due today and the habits already done today, in the owner's order, and the done count is taken over that list, so a weekdays or N-in-window habit ticked today stays listed and counted as done.
- **History:** 2026-12-13: settled by default, the list keeps habits already done today, as the design shows them ticked (HAB-002 AC4 would otherwise drop them). 2026-12-11: the design settles the widget. 2026-12-05: the summary is settled: done count of today's due habits and the list.

### HAB-019 The Routines page shows a year ring of points per stat
- **Status:** accepted
- **Acceptance:**
  1. The Routines page shows, for each of the six stats, a year ring over a rolling 365 days of
     earned over possible points across all habits (#142): the points earned divided by the points
     possible. It is computed from the stored events. Nothing is stored for it.
  2. If the first event is fewer than 365 days ago (for example 85 days), the ring starts there.
  3. A stat with no events shows an empty ring, not an error.
  4. The per-stat heatmap stays on the character page (CHR-007). No "fleet level eligibility" is
     shown.
  5. Possible points are what the schedules asked for. Extra ticks keep their points but never take
     the ring above 100%.
- **Default:** the cap applies to each habit in each schedule window, so extra ticks on one habit do not hide a miss on another.
- **History:** 2026-12-11: 100% is what was scheduled; extra ticks do not go above it (owner). 2026-12-05: added from the owner's decisions on #142. 2026-12-05 (second round):
  rolling 365 days, starting at the first entry. 2026-12-05 (third round): the measure is earned
  over possible points (the owner said "efficiency" was the wrong word, so the name is dropped);
  only the derivation of possible points remains Open.

### HAB-020 The Routines page shows summary cards
- **Status:** implemented
- **Delivered by:** #143
- **Acceptance:**
  1. The page shows an "integrity" card: the share of due habit slots done over the last 30 days.
  2. It shows a "cycle" card, a rolling 30 days, and the points earned this cycle.
  3. With no due slots in the cycle the cards show an empty state, not an error or a division by
     zero.
  4. A due slot is the habit showing as due (HAB-002 AC4): an N-in-window habit is due while its
     quota of N events in the window is not achieved, and a weekdays habit is due on its weekday
     until it is ticked.
  5. Each card compares its figure with the 30 days before. With no earlier data it shows no
     comparison.
- **Default:** a habit has a due slot on each owner's day from its creation day up to its archive day, when it is due at the start of that day (its schedule, with the trailing window ending the day before); the slot is done when that day's completion reaches 1. The cycle is the 30 days up to today and the comparison the 30 days before; no comparison is shown when those 30 days have no due slot. Points are the sum of every event's amounts in the cycle, archived habits included, rounded only for display.
- **History:** settled by default, 2026-12-13: the due slot, the done rule, the cycle and the comparison rule (the Default line). 2026-12-11: the cards compare with the previous 30 days (owner). 2026-12-05: added from the owner's decisions on #143; the cards' design exists.
  2026-12-05 (third round): the due slot defined (AC4); the Open is removed.
