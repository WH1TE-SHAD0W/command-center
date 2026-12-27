# Spec: watchtower

- **Module:** `watchtower` · **Prefix:** `WTC` · **Epic:** #102 (supersedes #2)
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
  1. Each target is one row in `watchtower_targets`: name, type (its check kind, WTC-005), provider,
     the provider's monitor id (that pair is unique), muted, current alert state and `archived_at`.
     Alert history (WTC-009) is a second table, `watchtower_alerts`.
  2. At first the only targets are UptimeRobot's monitors (WTC-003); other services are registered
     as targets later.
  3. Targets are archived, never deleted (ADR 0009).
  4. A target whose monitor disappears from UptimeRobot is archived.
- **History:** 2026-12-11: services are one table with a second for alert history, and a monitor deleted in UptimeRobot is archived (owner).

### WTC-002 UptimeRobot is a swappable connector under the watchtower
- **Status:** accepted
- **Acceptance:**
  1. The UptimeRobot connector lives in `api/src/connectors/watchtower/uptimerobot.ts`, behind an
     interface the watchtower module owns (ADR 0011 rule 6).
  2. Replacing the connector with another provider changes no watchtower service, controller or
     tool; a test runs the module against a fake provider.
  3. It calls UptimeRobot's API with a read-only API key held as a secret. The key is never
     logged, never returned and never in an error.
- **Default:** the secret is `UPTIMEROBOT_API_KEY`.
- **History:** 2026-12-11: the secret name was settled.

### WTC-003 The connector syncs UptimeRobot's monitors into targets automatically
- **Status:** accepted
- **Acceptance:**
  1. A scheduled run (PLT-015) makes every UptimeRobot monitor exist as exactly one target, with
     its provider and monitor id.
  2. A new monitor adds one target; running the sync twice creates no duplicate.
  3. The sync runs every 5 minutes.
  4. A target whose monitor is gone is archived (WTC-001).
- **History:** 2026-12-11: every 5 minutes, and the owner approves adding `triggers.crons` through #104.

### WTC-004 No check data from UptimeRobot is stored in D1; history is read live
- **Status:** accepted
- **Acceptance:**
  1. No table stores UptimeRobot's check results or response times.
  2. A target's status and check history come from UptimeRobot through the connector when they are
     asked for.
- **Default:** live reads may be cached for up to 5 minutes, without being stored in D1.
- **History:** 2026-12-11: caching settled.

### WTC-005 Check kinds are pluggable, and only HTTPS is used now
- **Status:** implemented
- **Delivered by:** #105
- **Acceptance:**
  1. `api/src/kinds/watchtower/` defines a check kind interface and a map of kinds. HTTPS, coming
     from UptimeRobot, is the only kind.
  2. Adding a kind is one new file plus one map entry (ADR 0011 rule 4).
  3. An unknown kind key is refused.

### WTC-006 A target's status is up, down or no data, from its last check
- **Status:** implemented
- **Delivered by:** #105
- **Acceptance:**
  1. The status is exactly `up`, `down` or `no_data` (one enum file in `api/src/enums/`), taken from the
     target's last check.
  2. A target that was never checked, or whose monitor is paused, is `no_data`.
- **History:** 2026-12-11: paused or never-checked targets show "no data" (owner).

### WTC-007 The worker alerts through Telegram when a target stays down
- **Status:** accepted
- **Acceptance:**
  1. When a target has been down for more than 5 minutes, one alert is sent. No further alert is
     sent while it stays down.
  2. When it comes back up, one recovery alert is sent.
  3. The API worker sends the alerts itself through the Telegram Bot API, with its own bot token
     held as a secret; Hermes is not involved.
  4. An alert carries no personal data, and the token is never logged.
  5. The app keeps its own alert state in D1; check results are still not copied (WTC-004).
- **Default:** the secrets are `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`; an alert names the service, its state and since when; a recovery alert follows only a sent down alert.
- **History:** 2026-12-11: 5 minutes, and the app's own alert state in D1 (owner).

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
- **History:** 2026-12-11: the owner confirmed that the app's own alert history is stored.

### WTC-010 Hermes reads status and history and mutes targets over MCP
- **Status:** accepted
- **Acceptance:**
  1. Tools read every target's status and history, and mute or unmute one, and `watchtower` is
     listed in `modules.ts`. The tools only validate and call the watchtower service.
  2. No tool adds a target or writes to UptimeRobot; monitors are managed there.
  3. Input is validated server-side; errors return text Hermes can relay.
- **Default:** the tools are `list_targets`, `get_target_history`, `mute_target` and `unmute_target`.
- **History:** 2026-12-11: monitors are managed in UptimeRobot, so Hermes reads and mutes only (owner).

### WTC-011 The watchtower has HTTP routes for the owner
- **Status:** accepted
- **Acceptance:**
  1. Routes list the targets with their status (WTC-006) and return one target's check history,
     read live (WTC-004). There is no `DELETE` route.
  2. Invalid input gets `400`, and an unknown target `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
  4. Routes also mute and unmute a target and list the alert history.
- **Default:** `GET /api/watchtower/targets`, `GET /api/watchtower/targets/:id/history`, `POST /api/watchtower/targets/:id/mute` and `/unmute`, and `GET /api/watchtower/alerts`.
- **History:** 2026-12-11: the browser also reads history and mutes (owner).

### WTC-012 The dashboard widget shows every target's status
- **Status:** accepted
- **Acceptance:**
  1. The widget shows every non-archived target as up, down or no data, through WTC-011.
  2. A failed fetch shows the shared error card (ADR 0011 rule 8); no targets shows an empty state.
  3. Built from the shared component library only. Escaping only.
  4. It shows 14 days of history.
  5. The header fault badge counts down targets only, and otherwise shows that all is fine.
- **History:** 2026-12-11: 14 days of history and a badge that counts down services (owner).

### WTC-013 The Systems page shows each target's last 30 days
- **Status:** accepted
- **Acceptance:**
  1. The page shows every non-archived target with its status and 30 days of history, through
     WTC-011.
  2. A failed fetch shows the shared error card; no targets shows an empty state.
  3. Escaping only. No wiring diagram, "degraded" state or "next check" is shown.
- **History:** 2026-12-11: added from the owner's answers. The wiring diagram comes later.
