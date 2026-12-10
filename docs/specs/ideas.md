# Spec: ideas

- **Module:** `ideas` · **Prefix:** `IDA` · **Epic:** #77
- **Intent:** context.md §5 (#3), §6, §8 Q12 · **ADRs:** 0004, 0005, 0007, 0009, 0010, 0011, 0013

## Purpose
A backlog of the problems and ideas the owner collects at meetups and conferences. Hermes captures
them from Telegram over MCP, and the owner can also add them in the browser. D1 is the source of
truth and replaces `ideas_backlog.json`. Each idea goes through a short lifecycle by status, can
be searched ignoring accents, and is archived, never deleted. There are no blueprints, no
categories or tags, and no promotion to GitHub issues. The people met are third-party personal
data: private in D1, never in logs, errors or fixtures. Later, read-only connectors (Meetup, Luma,
and maybe LinkedIn and newsletters) may feed events and enrich the people met (IDA-013, IDA-014).

## Requirements

### IDA-001 An idea holds what the owner noted at a meetup
- **Status:** accepted
- **Delivered by:** #78
- **Acceptance:**
  1. An idea has an id, an `external_id` (unique when present), a title, a note (the raw text), a
     source (free text: the meetup or event), `captured_at`, the people met (a JSON list), a status
     (one enum file, `api/src/enums/idea-status.ts`), `archived_at`, `created_at` and `updated_at`.
  2. There is no category, no tag, no blueprint and no meetup table.
  3. Nothing is deleted (ADR 0009).
  4. The migration is generated into `api/migrations/` (ADR 0013), and a synthetic idea
     round-trips through the local D1 unchanged.
- **Open:**
  - The table name (`ideas_ideas` proposed).
  - The id type (kitchen chose a text UUID).
  - The status values, for example `new`, `exploring`, `done`, `dropped`.
  - Is `external_id` required, or optional for ideas captured in the browser (IDA-010)?
  - The people shape: a list of names, or `[{ name, note }]`.
  - Whether the meetup date is its own field, or `captured_at` is enough.

### IDA-002 Capturing an idea is idempotent, and repeated ideas are welcome
- **Status:** accepted
- **Delivered by:** #79
- **Acceptance:**
  1. Capturing validates the input server-side and stores the idea with the initial status.
  2. A retry with the same `external_id` stores nothing and returns the original idea's id with
     `duplicate: true`.
  3. Two ideas with the same title or note are both stored.
  4. `captured_at` may be given and may lie in the past, so that existing `ideas_backlog.json`
     entries are imported once with their original dates and ids (for example `idea-001` as the
     `external_id`). A future date is refused.
  5. An empty title or note, or a malformed people list, is refused with a field-level error.
  6. The note and the people are never logged and never echoed in an error.
- **Open:** the maximum length of the title and the note.

### IDA-003 An idea can be corrected and triaged by status
- **Status:** accepted
- **Delivered by:** #80
- **Acceptance:**
  1. An update changes only the given fields (title, note, source, people) and re-validates them.
  2. Changing the status moves an idea to another status. A transition that is not allowed is
     refused with an error naming both statuses.
  3. An unknown id is refused with a not-found error.
- **Open:**
  - Which status transitions are allowed, or any status to any status.
  - Whether a status change records when it happened (for example `status_changed_at`).

### IDA-004 An idea can be archived and unarchived, never deleted
- **Status:** accepted
- **Delivered by:** #80
- **Acceptance:**
  1. Archiving sets `archived_at`; archiving twice is harmless. Unarchiving clears it.
  2. Archived ideas are left out of lists by default; getting one by id still returns it, marked
     archived.
  3. An unknown id is refused with a not-found error.

### IDA-005 Search finds ideas by title and note, ignoring accents
- **Status:** accepted
- **Delivered by:** #81
- **Acceptance:**
  1. An FTS5 index covers the ideas and stays correct after capture, update and archive; its
     migration is in the shared `api/migrations/` folder.
  2. Search matches title and note, ignoring case and accents: a query without accents finds text
     with them.
  3. Results can be filtered by status, and archived ideas are left out unless asked for.
  4. An empty query returns the newest ideas, paginated. The query is parameterised.
- **Open:**
  - Whether the index also covers the source and the people.
  - How the index stays in sync: SQL triggers (as kitchen chose for #20) or the service.
  - The maximum query length.

### IDA-006 Hermes captures, searches and reads ideas through MCP tools
- **Status:** accepted
- **Delivered by:** #82
- **Acceptance:**
  1. Tools capture an idea, search ideas, list ideas and get one idea, and `ideas` is listed in
     `modules.ts`. The tools only validate and call the ideas service.
  2. Their input is validated with the same schemas as the service.
  3. The capture tool returns the idea's id and the duplicate flag.
  4. Errors return text Hermes can relay, without echoing the note or the people.
- **Open:**
  - The tool names (`capture_idea`, `search_ideas`, `list_ideas` and `get_idea` proposed).
  - Whether Hermes may also triage over MCP (update, change status, archive), or only the browser
    does.

### IDA-007 The ideas have HTTP routes for the owner
- **Status:** accepted
- **Delivered by:** #83
- **Acceptance:**
  1. Routes list ideas with an optional search query and status filter, get one by id, create,
     update, change the status, and archive and unarchive. There is no `DELETE` route.
  2. Invalid input gets `400` with field errors, a disallowed status change `409`, and an unknown
     id `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
- **Open:** the paths, for example `GET` and `POST /api/ideas`, `GET` and `PATCH /api/ideas/:id`,
  `POST /api/ideas/:id/status`, `POST /api/ideas/:id/archive` and `POST /api/ideas/:id/unarchive`.

### IDA-008 The backlog page lists and searches ideas
- **Status:** accepted
- **Delivered by:** #84 (design: `docs/design/zora/star-chart.html`)
- **Acceptance:**
  1. The page lists non-archived ideas newest first, with title, source, date and status, and can
     filter by status.
  2. A search box uses IDA-005, and a query without accents finds text with them.
  3. No ideas, or no matches, shows an empty state.
  4. Built from the shared component library only. Escaping only, never `{@html}`.
- **Open:** design pending (ADR 0016, `theme.md`). The node or map view belongs to IDA-012, not
  here.

### IDA-009 Each idea has a page with triage controls
- **Status:** accepted
- **Delivered by:** #85 (design: `docs/design/zora/star-chart.html`)
- **Acceptance:**
  1. The page shows the title, note, source, date, people and status.
  2. Status and archive controls go through IDA-007; a refused change shows the API's error.
  3. An archived idea still opens, marked archived, with an unarchive control. An unknown id shows
     a 404 page.
  4. Escaping only, never `{@html}`.
- **Open:** design pending (ADR 0016, `theme.md`).

### IDA-010 The owner captures and edits ideas in the browser
- **Status:** accepted
- **Delivered by:** #86 (no design yet)
- **Acceptance:**
  1. A form creates an idea (title, note, source, date, people) through IDA-007. The API validates
     again and is authoritative.
  2. The same form edits an existing idea's fields.
  3. Invalid input shows the field errors next to the fields, and nothing is stored.
  4. Escaping only, never `{@html}`.
- **Open:**
  - Design pending (ADR 0016, `theme.md`).
  - Where the form lives: its own page (`/ideas/new`), or inline on the backlog and idea pages.

### IDA-011 The dashboard widget shows what waits for triage
- **Status:** accepted
- **Delivered by:** #87 (no Bridge node in the design yet)
- **Acceptance:**
  1. The widget shows the number of ideas in the initial status and the newest idea's title.
  2. A failed fetch shows the shared error card (ADR 0011 rule 8); no ideas shows an empty state.
  3. Built from the shared component library only. Escaping only.
- **Open:**
  - Design pending (ADR 0016, `theme.md`).
  - Whether this needs a small summary endpoint, or the list route (IDA-007) is enough.

### IDA-012 Ideas are grouped by meaning through embeddings the API makes itself
- **Status:** accepted
- **Delivered by:** #88 (later stage)
- **Acceptance:**
  1. When an idea is captured or its title or note changes, the API makes an embedding of it with
     its own model call (Workers AI) and stores the vector.
  2. Embedding runs in the background (Cloudflare Queues, ADR 0011 rule 3): capture does not wait
     for it and still succeeds when the model call fails. A failed embedding is retried, and an
     idea without a vector is reported, not hidden.
  3. A route returns an idea's nearest ideas by similarity, and data for an overlapping node or map
     layout of the whole backlog.
  4. Existing ideas can be embedded in one backfill run.
  5. The note is never logged.
- **Open:**
  - The model, and whether the vectors live in Vectorize or in D1.
  - The new bindings (AI, and maybe Vectorize and a queue) change `wrangler.jsonc`: they need the
    owner's explicit OK, and maybe an ADR.
  - Whether the embedding provider is a connector (ADR 0011 rule 6), so that it can be swapped.
  - The note text leaves D1 for the model (Workers AI runs on Cloudflare). Is that acceptable?
  - The node or map visual itself needs a UI design first.

### IDA-013 Event connectors bring real events in as the source of an idea
- **Status:** accepted
- **Delivered by:** #209 (later stage)
- **Acceptance:**
  1. The Meetup API and the Luma API are read-only event sources, each a swappable connector under
     the ideas module (ADR 0011 rule 6): kinds behind one interface in `api/src/kinds/ideas/`, and
     a new connector is added without changing the others or the ideas service.
  2. A connector pulls the events the owner attended or RSVP'd to, each with an external event id,
     a title and a date, so that an idea's `source` can be picked from a real event with a date.
  3. The API worker's `scheduled()` handler (Cron Trigger) polls every connector, because both are
     reachable from the internet.
  4. Importing is idempotent by external event id: polling the same events twice stores each
     event once, and a changed event updates the stored one. Nothing is deleted (ADR 0009); an
     event that disappears from the provider stays stored.
  5. A connector that fails (network error, a non-2xx status, an invalid payload, missing
     credentials) is recorded and does not stop the other connectors or fail the cron run.
  6. Credentials are Worker secrets. They, the event payloads and any attendee data are never
     logged and never echoed in an error or a fixture; tests use synthetic events and a fake
     connector.
- **Open:**
  - The exact API access, plans and authentication for Meetup and for Luma, and whether each
    offers an API that returns the owner's own attended or RSVP'd events at all.
  - Whether event data is stored in its own table (the "no meetup table" rule in IDA-001 would
    need revisiting) or only snapshotted onto the idea.
  - Whether the event date becomes its own field on the idea, or `captured_at` stays enough.
  - The poll frequency.
  - New secrets change the worker's configuration: they need the owner's explicit OK.

### IDA-014 People enrichment and newsletters come through further connectors
- **Status:** accepted
- **Delivered by:** #209 (later stage)
- **Acceptance:**
  1. A LinkedIn connector, behind the same kind of interface as IDA-013, can look up a profile
     for a person met, from a name or a profile URL, and the result is stored privately in D1
     with that idea's people.
  2. The looked-up data is third-party personal data: it is never logged, never put in an
     error message and never in a fixture. Tests use a fake connector and synthetic people.
  3. A failed or refused lookup leaves the idea and its people unchanged, and does not fail
     capturing or updating the idea.
  4. If the owner's further newsletter sources are added, each is its own connector and its
     items reach the ideas module through the same idempotent, external-id based path as
     IDA-002; nothing is deleted (ADR 0009).
- **Open:**
  - LinkedIn's API is tightly restricted. Whether any permitted access route exists must be
    verified first; the connector may be infeasible, in which case this requirement is retired
    or reduced to newsletters.
  - What "newsletter aggregation" means: ingesting newsletters as ideas, or something else.
  - Which newsletter sources, and how they are received (pushed through `/api/ingest/*`, or by
    email).
  - Whether the people stay a JSON list or take a shape with a profile URL (see the people
    shape in IDA-001).
