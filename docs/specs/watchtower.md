# Spec: watchtower

- **Module:** `watchtower` · **Prefix:** `WTC` · **Epic:** none yet (#2, to be superseded)
- **Intent:** context.md §4, §5 (#2), §8 Q7, Q8, Q13 · **ADRs:** 0003, 0004, 0009, 0011

## Purpose
Shows whether the owner's services are up, and alerts when one stays down. It starts minimal: the
only source is UptimeRobot, brought in through a swappable connector. Targets are this app's own
records, synced from UptimeRobot's monitors, while the check history stays in UptimeRobot and is
read live. The worker itself sends alerts through Telegram, because Hermes runs on the LAN and
cannot report that the LAN is down. Not in scope yet: the LAN probe (when a LAN service is added,
it pushes to `POST /api/ingest/checks` with an Access service token, ADRs 0003 and 0004), the "LAN
probe silent" alert, and the failed-job alert, which was dropped.

## Requirements

### WTC-001 Targets are stored in a D1 table, one per monitored service
- **Status:** accepted
- **Acceptance:**
  1. Each target is one row. A provider-backed target records its provider and the provider's
     monitor id, and that pair is unique.
  2. At first the only targets are UptimeRobot's monitors (WTC-003); other services are registered
     as targets later.
  3. Targets are archived, never deleted (ADR 0009).
- **Open:**
  - The table name and its fields.
  - Whether a synced monitor that disappears from UptimeRobot archives its target.

### WTC-002 UptimeRobot is a swappable connector under the watchtower
- **Status:** accepted
- **Acceptance:**
  1. The UptimeRobot connector lives in `api/src/connectors/watchtower/uptimerobot.ts`, behind an
     interface the watchtower module owns (ADR 0011 rule 6).
  2. Replacing the connector with another provider changes no watchtower service, controller or
     tool; a test runs the module against a fake provider.
  3. It calls UptimeRobot's API with a read-only API key held as a secret. The key is never
     logged, never returned and never in an error.
- **Open:** the secret's name.

### WTC-003 The connector syncs UptimeRobot's monitors into targets automatically
- **Status:** accepted
- **Acceptance:**
  1. A scheduled run (PLT-015) makes every UptimeRobot monitor exist as exactly one target, with
     its provider and monitor id.
  2. A new monitor adds one target; running the sync twice creates no duplicate.
- **Open:**
  - The cron interval.
  - What happens to a target whose monitor disappears (see WTC-001).

### WTC-004 No check data from UptimeRobot is stored in D1; history is read live
- **Status:** accepted
- **Acceptance:**
  1. No table stores UptimeRobot's check results or response times.
  2. A target's status and check history come from UptimeRobot through the connector when they are
     asked for.
- **Open:** caching of live reads, given UptimeRobot's API rate limits.

### WTC-005 Check kinds are pluggable, and only HTTPS is used now
- **Status:** accepted
- **Acceptance:**
  1. `api/src/kinds/watchtower/` defines a check kind interface and a map of kinds. HTTPS, coming
     from UptimeRobot, is the only kind.
  2. Adding a kind is one new file plus one map entry (ADR 0011 rule 4).
  3. An unknown kind key is refused.

### WTC-006 A target's status is up or down, from its last check
- **Status:** accepted
- **Acceptance:**
  1. The status is exactly `up` or `down` (one enum file in `api/src/enums/`), taken from the
     target's last check.
- **Open:** what a target shows before its first check, or while its monitor is paused in
  UptimeRobot.

### WTC-007 The worker alerts through Telegram when a target stays down
- **Status:** accepted
- **Acceptance:**
  1. When a target has been down for more than N minutes, one alert is sent. No further alert is
     sent while it stays down.
  2. When it comes back up, one recovery alert is sent.
  3. The API worker sends the alerts itself through the Telegram Bot API, with its own bot token
     held as a secret; Hermes is not involved.
  4. An alert carries no personal data, and the token is never logged.
- **Open:**
  - N.
  - How "down for more than N minutes" and "one alert per transition" work while no UptimeRobot
    data is stored in D1 (WTC-004). Storing this app's own alert state looks consistent with that,
    but the owner has not confirmed it.
  - The names of the bot token and chat id secrets.
  - The alert wording.
  - Is a recovery alert sent only after a down alert was sent?

### WTC-008 A target can be muted, and a muted target sends no alerts
- **Status:** accepted
- **Acceptance:**
  1. Muting (pausing) a target is stored per target; a muted target sends no alerts.
  2. Unmuting resumes its alerts.
  3. For a provider-backed target, muting changes only this app; the monitor keeps running in
     UptimeRobot.

### WTC-009 Every alert sent is stored in the alert history
- **Status:** accepted
- **Acceptance:**
  1. Each down and recovery alert is recorded with its target, its type and the time it was sent.
  2. Alert history is never deleted (ADR 0009).
- **Open:** confirm that storing alert history (this app's own records) fits "no data from
  UptimeRobot in D1" (WTC-004).

### WTC-010 Hermes reads status and adds or pauses targets over MCP
- **Status:** accepted
- **Acceptance:**
  1. Tools read every target's status, add a target, and pause or unpause one, and `watchtower` is
     listed in `modules.ts`. The tools only validate and call the watchtower service.
  2. For a provider-backed target, adding or pausing only registers or mutes it here; the monitor
     itself stays managed in UptimeRobot, and no tool writes to UptimeRobot.
  3. Input is validated server-side; errors return text Hermes can relay.
- **Open:**
  - The tool names.
  - How adding a target relates to the automatic sync (WTC-003) for UptimeRobot monitors.
  - The owner said this requirement "might change at this stage".

### WTC-011 The watchtower has HTTP routes for the owner
- **Status:** accepted
- **Acceptance:**
  1. Routes list the targets with their status (WTC-006) and return one target's check history,
     read live (WTC-004). There is no `DELETE` route.
  2. Invalid input gets `400`, and an unknown target `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
- **Open:**
  - The paths.
  - Whether the browser can also mute or pause a target, and read the alert history.

### WTC-012 The dashboard widget shows every target's status
- **Status:** accepted
- **Acceptance:**
  1. The widget shows every non-archived target as up or down, through WTC-011.
  2. A failed fetch shows the shared error card (ADR 0011 rule 8); no targets shows an empty state.
  3. Built from the shared component library only. Escaping only.
- **Open:** design pending (ADR 0016, `theme.md`).
