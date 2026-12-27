# Spec: jobs

- **Module:** `jobs` · **Prefix:** `JOB` · **Epic:** #57
- **Intent:** context.md §5 (#1), §7, §8 Q14 · **ADRs:** 0004, 0006, 0007, 0009, 0010, 0011, 0013

## Purpose
The status and run history of the cron jobs Hermes runs on the LAN. Hermes is the local connector:
a job is registered once, as a row and not as code, and then each finished run is reported over
MCP. Every job has a kind, so a job that needs its own widget or interactions is added as a new
kind. The dashboard only shows jobs: it never triggers or re-runs one, there is no overdue or
missed-run detection, and alerts belong to the watchtower, not here. Nothing is ever deleted.

## Requirements

### JOB-001 Every job has a kind, and kinds are pluggable
- **Status:** implemented
- **Delivered by:** #59
- **Acceptance:**
  1. `api/src/kinds/jobs/` defines a job kind interface and a map of kinds. The first kind, `basic`, accepts runs without a payload.
  2. Each kind declares a schema for its job config and one for its run payload. A config or
     payload that fails its kind's schema is refused with field-level errors.
  3. Adding a kind is one new file plus one map entry (ADR 0011 rule 4); a test registers a
     synthetic kind to prove it.
  4. An unknown kind key is refused.
- **Default:** besides its two schemas a kind declares a label and a one-line summary of a run.
- **History:** 2026-12-11: the owner chose `basic` as the first kind.

### JOB-002 Jobs and their runs are stored, and run history is kept
- **Status:** accepted
- **Delivered by:** #60
- **Acceptance:**
  1. A job (table `jobs_jobs`) has an auto-increment integer id, a unique key (what Hermes reports against), a name, a kind (JOB-001), a
     config (JSON, checked by the kind), an optional schedule text (shown only), `archived_at`, `created_at`
     and `updated_at`.
  2. A run (table `jobs_runs`) has an auto-increment integer id, a unique `external_id`, its job's id, a status, `ok` or `failed` (one enum file, `api/src/enums/job-run-status.ts`), `started_at`, `finished_at`, an optional summary (the text of the output), an
     optional payload (JSON, checked by the kind) and `created_at`.
  3. Run history is kept, never pruned, and nothing is deleted (ADR 0009).
  4. The migration is generated into `api/migrations/` (ADR 0013), and a synthetic job with two
     runs round-trips through the local D1 unchanged.
- **History:** 2026-12-11: tables, ids, statuses and the schedule text settled by the owner.

### JOB-003 Hermes registers a job once by its key
- **Status:** accepted
- **Delivered by:** #61
- **Acceptance:**
  1. Registering validates the input server-side and creates the job. A new job needs no code
     change.
  2. Registering an existing key again updates its name, schedule and config instead of creating
     a second job, and the result says it was an update.
  3. An empty key, a key outside the agreed format, or an unknown kind is refused with a
     field-level error.
  4. Registering an existing key with a different kind is refused.
- **Default:** a key is lowercase kebab-case; registering an archived key brings the job back.
- **History:** 2026-12-11: Hermes creates, updates and archives jobs, and a job never changes its kind (owner).

### JOB-004 A job can be archived and unarchived, never deleted
- **Status:** accepted
- **Delivered by:** #61
- **Acceptance:**
  1. Archiving sets `archived_at`; archiving twice is harmless. Unarchiving clears it.
  2. Archived jobs are left out of the job list by default; getting one by key still returns it,
     marked archived.

### JOB-005 Each finished run is recorded once
- **Status:** accepted
- **Delivered by:** #62
- **Acceptance:**
  1. Reporting a run for a registered job stores it and returns
     `{ accepted: true, duplicate: false, run_id }`.
  2. A retry with the same `external_id` stores nothing and returns
     `{ accepted: true, duplicate: true, run_id }` with the original run's id.
  3. An unknown job key, an unknown status, a `finished_at` before `started_at`, or a payload the
     job's kind rejects is refused with a field-level error.
  4. The summary and payload are stored, but never logged and never echoed in an error.
  5. A run reported for an archived job is accepted, and the job is unarchived.
- **Default:** the summary is at most 2,000 characters.
- **History:** 2026-12-11: a run for an archived job is accepted and brings it back (owner).

### JOB-006 Hermes registers jobs and reports runs through MCP tools
- **Status:** accepted
- **Delivered by:** #63
- **Acceptance:**
  1. One tool registers a job and one reports a run, and `jobs` is listed in `modules.ts`. The
     tools only validate and call the jobs service.
  2. Their input is validated with the same schemas as the service.
  3. The report tool's response is the acknowledgement (accepted, duplicate, run id), so Hermes
     needs no read call to confirm.
  4. Errors return text Hermes can relay (which field, an unknown key) without echoing the summary
     or payload.
  5. Hermes can also list jobs (key, name, kind, archived) and archive one. No tool deletes.
- **Default:** the tools are `register_job`, `report_job_run`, `list_jobs` and `archive_job`.
- **History:** 2026-12-11: Hermes also lists and archives jobs (owner).

### JOB-007 The jobs have HTTP routes for the owner
- **Status:** accepted
- **Delivered by:** #64
- **Acceptance:**
  1. Routes list the jobs (archived ones only on request), each with its last run's status,
     finished time and duration; get one job by key; list a job's runs newest first, paginated;
     and archive and unarchive a job. There is no `DELETE` route.
  2. Invalid input gets `400` with field errors, and an unknown key gets `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
- **Default:** `GET /api/jobs`, `GET /api/jobs/:key`, `GET /api/jobs/:key/runs?cursor=`, `POST /api/jobs/:key/archive` and `POST /api/jobs/:key/unarchive`; 50 runs a page.
- **History:** 2026-12-11: the owner kept the browser archive routes, which later background jobs also use.

### JOB-008 The dashboard widget shows each job's last run
- **Status:** accepted
- **Delivered by:** #65 (design: `docs/design/zora/bridge.html`)
- **Acceptance:**
  1. The widget shows every non-archived job with its last run's status, fetched through JOB-007.
  2. A failed fetch shows the shared error card (ADR 0011 rule 8); no jobs shows an empty state.
  3. Built from the shared component library only. User content is escaped, never `{@html}`.
- **History:** 2026-12-11: the owner confirmed that the home page lists every job.

### JOB-009 Each job has a page with its run history
- **Status:** accepted
- **Delivered by:** #66 (design: `docs/design/zora/tasks.html`)
- **Acceptance:**
  1. The page shows the job's name, kind and schedule text, and its runs newest first (status,
     start, duration, summary), paginated.
  2. A job kind can add its own section to the page; the first kind adds none.
  3. An archived job still opens, marked archived. An unknown key shows a 404 page.
  4. Escaping only, never `{@html}`.
- **Default:** a kind's section is plugged in through a component map keyed by kind under `web/src/components/jobs/`.
- **History:** 2026-12-11: a job without a page of its own opens this plain history page (owner).

### JOB-010 The owner reviews and approves Instagram posts in that job's widget and page
- **Status:** accepted
- **Deferred:** out of scope for now; kept as an idea.
- **Delivered by:** #67 (placeholder)
- **Acceptance:** (draft; Hermes refines it)
  1. An Instagram job kind (JOB-001) defines its run payload: the posts prepared in that run, each
     with an image reference and a caption.
  2. The Instagram job's widget and its job page section (JOB-008, JOB-009) show the pending posts
     with their images.
  3. The owner approves or rejects each post in the browser. The decision is stored and never
     deleted.
  4. Hermes reads the decisions over MCP (it pulls, because the worker cannot reach the LAN) and
     reports back when a post is published.
  5. Captions are never logged.
- **Open:**
  - This is a placeholder. Hermes refines it, and probably splits it, from the context before any
    issue starts; every item above is a draft.
  - How images are shown: the media lives in Hermes's own R2 bucket. Link to it, copy each image
    into this app's R2 through `request_upload` (KIT-011), or proxy it.
  - Whether a rejection carries a note, and whether a pending post expires.
  - Whether the Immich metadata is shown.
- **History:** 2026-12-11: the owner put the Instagram page out of scope for now.

### JOB-011 The Automation page gives an overview of every job
- **Status:** accepted
- **Delivered by:** #66 (design: `docs/design/zora/tasks.html`)
- **Acceptance:**
  1. One page lists every non-archived job with its last run's status and time, and opens a job's
     page (JOB-009). It changes no job.
  2. The page is called Automation, with its starship name from the theme (THM-002).
  3. Missed-run marks, a health score and a "next window" are not shown.
- **History:** 2026-12-11: added from the owner's answers; the page was called Tasks in the design. Worker
  background jobs on the same page are a later idea.
