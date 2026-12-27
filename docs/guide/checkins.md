# Nightly check-ins

Hermes asks the questions in the evening and saves your answers here. Hermes can write a check-in but
never read one back: every reply it gets holds only the check-in's id, its day and whether it was a
retry (CHK-005).

## Connect once

Connect Hermes to the app's MCP server first: see
[using-the-app.md](using-the-app.md#connecting-hermes).

## What Hermes can do (CHK-005)

| Tool | What it does |
|---|---|
| `submit_checkin` | Saves the check-in: `externalId`, `answers` (a list of `{ question, answer }`) and an optional `day` |
| `update_checkin` | Corrects a saved check-in: its `id` and the new `answers` |

- **One per day.** A second check-in for the same day is refused, and the reply names the day and the
  id of the one that is already there (CHK-002).
- **The day** ends at 03:00 Europe/Dublin, so a check-in at 01:30 counts for the day before. Give
  `day` (`YYYY-MM-DD`) to fill in a past day; a future day is refused (CHK-003).
- **Retries.** Sending the same `externalId` again stores nothing and returns the first reply with
  `duplicate: true` (CHK-002).
- **Corrections** replace the whole list of answers, so Hermes sends all of them, not only the
  changed one. The day and the submission time stay the same.
- **Limits.** 1 to 20 answers, and at most 2000 characters for each question and each answer
  (CHK-002).

## Reading them yourself (CHK-006)

The API serves your check-ins to your own Access login only: `GET /api/checkins?from=&to=` for a
range of up to 366 days, and `GET /api/checkins/<day>` for one day.

## Not there yet

There is no page for check-ins in the browser yet, and nothing is ever deleted.
