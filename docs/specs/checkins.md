# Spec: checkins

- **Module:** `checkins` · **Prefix:** `CHK` · **Epic:** #132 (split from #57 on 2026-11-29)
- **Intent:** context.md §5 (#1), §5.2 (the day), §5.3, §6 · **ADRs:** 0003, 0007, 0009, 0010, 0011, 0013

## Purpose
Stores the nightly check-in Hermes holds with the owner at 23:30, one per day. The answers are a
format-neutral list of questions and answers, because the check-in format is still open (context
§8). Input comes from Hermes only, and Hermes gets only an acknowledgement back: it never reads
check-ins. The browser is read-only. A check-in carries no habit ticks: Hermes ticks habits through
the habits MCP tools (HAB-013). Hermes also reports the nightly check-in as a job (`jobs.md`). Check-ins are the most
sensitive data in the app.

## Requirements

### CHK-001 A check-in is stored once per day, as a format-neutral list of answers
- **Status:** accepted
- **Delivered by:** #69
- **Acceptance:**
  1. A check-in is a row in the `diary` table with an auto-increment integer id, a unique
     `external_id`, a unique `day` (`YYYY-MM-DD`), answers (JSON `[{ question, answer }]`, where
     question and answer are plain strings), `submitted_at` and `created_at`. It carries no habit
     ticks.
  2. Nothing is deleted (ADR 0009).
  3. The migration is generated into `api/migrations/` (ADR 0013), and a check-in with synthetic
     questions and answers round-trips through the local D1 unchanged.
  4. `diary` has no `archived_at`. Entries are updated in place (CHK-005) and never deleted
     (ADR 0009).
- **History:** 2026-12-05 (third round): no `archived_at` (owner); entries are updated in place and
  never deleted; the Open is removed. 2026-12-05 (second round): table `diary`, auto-increment integer id, question and
  answer are plain strings; those three Open items are removed. 2026-12-05: habit ticks removed from the check-in (HAB-012 retired); the tick-shape
  Open item is gone with them.

### CHK-002 Hermes submits a check-in in one call, and a second one for the same day is refused
- **Status:** implemented
- **Delivered by:** #70
- **Acceptance:**
  1. The input is validated server-side: an `external_id`, a non-empty list of
     `{ question, answer }` and an optional `day`. Habit ticks are not accepted.
  2. A second check-in for a day that already has one is refused with a duplicate error carrying
     the existing check-in's id and day.
  3. A retry with the same `external_id` stores nothing and returns the original acknowledgement
     with `duplicate: true`.
  4. Answers are never logged and never echoed in an error.
  5. A check-in holds at most 20 answers, and each question and each answer is at most 2000
     characters; more is refused with a field-level validation error.
- **Default:** the external id is 1 to 200 characters after trimming; a question is not blank; an
  answer may be empty.
- **History:** settled by default, 2026-12-10: the external id and the blank-question and empty-answer
  rules above. 2026-12-05 (fourth round): limits accepted by the owner: 20 answers, 2000 characters
  each; the Open is removed. 2026-12-05: habit ticks removed from the input (HAB-012 retired).

### CHK-003 The API works out the check-in's day, and Hermes may backfill
- **Status:** implemented
- **Delivered by:** #70
- **Acceptance:**
  1. Without `day`, the day comes from the submission time through the day boundary (PLT-014): a
     check-in at 01:30 Dublin time counts for the previous day.
  2. With `day`, the check-in is a backfill for that day. A future day is refused.
- **Default:** a future day is any day after the owner's current day (PLT-014); today is allowed.
- **History:** settled by default, 2026-12-10: a future day is a day after the owner's current day.

### CHK-004 A submitted check-in emits an event, never carrying the answers
- **Status:** accepted
- **Delivered by:** #70
- **Acceptance:**
  1. On success the service dispatches `checkin.submitted` (PLT-013) with the payload
     `{ checkin_id, day, submitted_at }`, and not the answers or any ticks.
  2. With no listener registered, or a listener that fails (PLT-013 AC5), the submission still
     succeeds.
  3. A retry with the same `external_id` does not dispatch the event again; it returns the
     original acknowledgement (CHK-002 AC3).
  4. An update of a check-in (CHK-005) does not dispatch `checkin.submitted`; it only changes the
     stored values.
- **History:** 2026-12-05 (fourth round): an update does not dispatch the event (owner); the Open
  is removed. 2026-12-05 (third round): the owner confirmed `checkin.submitted` with payload
  `{ checkin_id, day, submitted_at }`. 2026-12-05 (second round): the event and payload proposed at
  the owner's request. 2026-12-05: the event no longer carries habit ticks (HAB-012 retired); a retry does
  not dispatch again.

### CHK-005 Hermes submits and updates through MCP tools and never reads check-ins back
- **Status:** accepted
- **Delivered by:** #71
- **Acceptance:**
  1. One tool submits a check-in and one MCP tool, `update_checkin`, updates an existing
     check-in's entry; there is no HTTP route for the update. `checkins` is listed in
     `modules.ts`. Each tool only validates and calls the check-ins service, with the same limits
     as CHK-002 AC5.
  2. The response is the acknowledgement only: the check-in's id, its day and the duplicate flag.
     It never returns answers.
  3. No MCP tool reads check-ins back: `tools/list` holds only the submit and update tools for this
     module. The update's response is also an acknowledgement only, never the answers.
  4. A second check-in for the same day returns error text Hermes can relay: the day, already
     submitted.
  5. Updating an unknown check-in returns error text Hermes can relay, and invalid input is
     refused with field errors.
  6. An update finds the check-in by its id and leaves `submitted_at` unchanged.
- **Default:** the submit tool is `submit_checkin`, and an update replaces the whole answer list.
- **History:** 2026-12-11: tool name and update behaviour settled. 2026-12-05 (fourth round): the update is an MCP tool, not an HTTP route (owner); its
  name `update_checkin` is a spec-writer proposal; input validated with the submit limits; the
  proposed default is that an update replaces the whole answer list, awaiting the owner's
  confirmation. 2026-12-05 (third round): an update finds the check-in by id and keeps
  `submitted_at`; whether it is MCP or HTTP is Open. 2026-12-05 (second round): the owner asked for an MCP tool to update an entry; added
  as AC1, AC3 and AC5. Reading check-ins back by Hermes stays forbidden.

### CHK-006 The owner reads check-ins through read-only HTTP routes
- **Status:** implemented
- **Delivered by:** #72
- **Acceptance:**
  1. Routes list check-ins by date range and get one by day. There is no create, update or
     `DELETE` route, because input comes from Hermes only.
  2. A malformed date or range gets `400`. A day without a check-in gets `404`.
  3. Only the owner's Access JWT is accepted (PLT-002): without it, `401`, and a service token is
     refused.
  4. Responses carry `Cache-Control: private, no-store`.
- **Default:** `GET /api/checkins?from=YYYY-MM-DD&to=YYYY-MM-DD` returns the check-ins from `from` to `to`, both days included, newest first; both dates are required, `from` is not after `to`, and the range is at most 366 days (longer is `400`). `GET /api/checkins/:day` (`YYYY-MM-DD`) returns one check-in, or `404` when that day has none. A service token gets `403`.
- **History:** settled by default, 2026-12-10: the paths above and a maximum range of 366 days, both ends included (about one year, so a leap year fits); a service token gets `403`.

### CHK-007 The Evening Log page shows last night and the past 30 nights
- **Status:** accepted
- **Delivered by:** #73 (design: `docs/design/zora/evening-log.html`)
- **Acceptance:**
  1. The page shows the latest check-in with all its questions and answers, and a strip of the past
     30 nights with missed nights marked. Choosing a night shows that day.
  2. A day without a check-in shows an empty state, not an error.
  3. Escaping only, never `{@html}`.
- **Default:** the page is `/evening-log`. The latest check-in is looked for in the past 366 days
  (CHK-006). The panel is titled Tonight, Last night or Latest log by the check-in's day. The
  submitted time is Europe/Dublin, with the date for a backfill. "Day closed" shows once the day has
  ended (PLT-014). An empty answer shows "No answer". The page is sent with
  `Cache-Control: private, no-store`.
- **History:** settled by default, 2026-12-27: the page's address, titles, times and empty answer above.
  2026-12-11: the page follows the design instead of a list (owner).

### CHK-008 The dashboard widget shows whether tonight's check-in is done
- **Status:** accepted
- **Delivered by:** #74 (design: `docs/design/zora/bridge.html`)
- **Acceptance:**
  1. The widget shows a done mark when today's check-in (the owner's day, PLT-014) is submitted, and
     the 23:30 time when it is not.
  2. A failed fetch shows the shared error card (ADR 0011 rule 8).
  3. Built from the shared component library only. No answer text is shown on the dashboard
     unless the design decides otherwise.
- **History:** 2026-12-11: the node shows the time or a done mark only (owner).

### CHK-009 The Evening Log shows what was done that day
- **Status:** accepted
- **Delivered by:** #145
- **Acceptance:**
  1. For the shown day, a panel lists the habits ticked on that date. A day with none shows an empty
     state.
  2. The data comes from the habits API; neither module imports the other (ADR 0011).
- **History:** 2026-12-11: added from the owner's answer; it replaces the design's "Ticked by this log",
  because check-ins no longer tick habits.
