# Spec: kitchen

- **Module:** `kitchen` · **Prefix:** `KIT` · **Epic:** #6
- **Intent:** context.md §5.1 · **ADRs:** 0007, 0008, 0009, 0013

## Purpose
A catalogue of the recipes the owner has cooked, shown as a restaurant-style menu grouped by dish
type. Tapping a dish opens the full recipe. Dishes mostly come in through Hermes over MCP. There is
no meal plan and no grocery list, and nothing is ever deleted.

## Requirements

### KIT-001 Recipe types are a fixed list in menu order
- **Status:** implemented
- **Delivered by:** #16 (PR #34)
- **Acceptance:**
  1. The types are exactly: starter, soup, main, side, dessert, breakfast, snack, drink, sauce, in
     that order. The order is the menu order.
  2. Validation rejects any other value.

### KIT-002 Recipe tags are a fixed, extendable list
- **Status:** implemented
- **Delivered by:** #16 (PR #34)
- **Acceptance:**
  1. The tags are: bbq, meat, sweet, slovak, sunday-dish, saturday-dish, friday-dish,
     wednesday-dish. Multi-word tags are stored in kebab-case.
  2. Validation rejects any other value. The list is an enum that is easy to extend.

### KIT-003 A recipe holds every field the owner gives it
- **Status:** implemented
- **Delivered by:** #17 (PR #50)
- **Acceptance:**
  1. A recipe has a text UUID id, a name, a normalised name, a variant label (`""` for the
     original), a type (KIT-001), tags (KIT-002, default none), optional servings, an optional
     source URL, ingredients (default none), optional steps (a list of strings), `archived_at`,
     `created_at` and `updated_at` (which moves on every update).
  2. An ingredient is `{ name, amount, unit, note }`. `amount` is an optional number; `amount` and
     `unit` may be empty, and "to taste" goes in `note`.
  3. Among active recipes (not archived), the normalised name and variant are unique together.
  4. A recipe with ingredients round-trips through the database unchanged.

### KIT-004 A recipe has photos
- **Status:** implemented
- **Delivered by:** #17 (PR #50)
- **Acceptance:**
  1. A photo has an id, its recipe's id, its R2 key, `created_at` and `archived_at`.
  2. Photos are archived, never deleted.

### KIT-005 Creating a recipe refuses a duplicate, ignoring case and accents
- **Status:** implemented
- **Delivered by:** #18 (PR #153)
- **Acceptance:**
  1. Input is validated server-side, and the recipe is stored.
  2. Creating "Bryndzové halušky" while an active "bryndzove halusky" with the same variant exists
     is refused with a duplicate error carrying the existing recipe's id and name.
  3. An archived recipe does not block a new one with the same name.
  4. An unknown type or tag, an empty name or a malformed ingredient is refused with a field-level
     validation error.
  5. Input over a limit is refused the same way. Limits: name 200 characters, variant 100,
     servings a whole number from 1 to 100, source URL http or https and 2000 characters, 100
     ingredients (name 200, unit 30, note 500, amount 0 or more), 100 steps of 2000 characters.
  6. Variant labels ignore case and accents, as names do. The label is stored in lowercase without
     accents.
- **History:** 2026-11-30: the owner set the input limits and the variant rule (AC5, AC6).

### KIT-006 A recipe can be updated
- **Status:** implemented
- **Delivered by:** #19 (PR #155)
- **Acceptance:**
  1. An update changes only the given fields and re-validates them.
  2. Changing the name runs the KIT-005 duplicate check.

### KIT-007 A recipe can be archived and unarchived, never deleted
- **Status:** implemented
- **Delivered by:** #19 (PR #155)
- **Acceptance:**
  1. Archiving sets `archived_at`; archiving twice is harmless. Nothing is ever deleted.
  2. Archived recipes are left out of lists by default; getting one by id still returns it, marked
     archived.
  3. Unarchiving clears `archived_at`.
  4. Unarchiving runs the KIT-005 duplicate check: with an active recipe of the same name and
     variant, it is refused with the duplicate error. The owner may give a new variant label with
     the unarchive, which then applies.
- **History:** 2026-11-30: the owner settled that unarchiving runs the duplicate check (AC4).

### KIT-008 Search finds recipes by name, tag or ingredient, ignoring accents
- **Status:** implemented
- **Delivered by:** #20 (PR #154)
- **Acceptance:**
  1. An FTS5 index covers name, tags and ingredient names, with a tokenizer that removes diacritics;
     its migration is in the shared `api/migrations/` folder.
  2. "halusky" finds "Bryndzové halušky"; a tag finds its recipes; an ingredient name finds its
     recipes.
  3. Archived recipes aren't returned, and the index stays correct after create, update and archive.
  4. An empty or over-long query gets a validation error. The query is parameterised.
  5. Each word of the query matches the start of a word ("halus" finds "halušky"), and every word
     must match. A query is at most 100 characters.
- **History:** 2026-11-30: the owner set how a query matches and its limit (AC5).

### KIT-009 The kitchen has HTTP routes
- **Status:** implemented
- **Delivered by:** #21
- **Acceptance:**
  1. `GET` and `POST /api/kitchen/recipes` (list with an optional search query, create),
     `GET` and `PATCH /api/kitchen/recipes/:id`, `POST /api/kitchen/recipes/:id/archive` and
     `POST /api/kitchen/recipes/:id/unarchive`. There is no `DELETE` route.
  2. Invalid input gets `400` with field errors, a duplicate `409` with the existing id, an unknown
     id `404`.
  3. Every route is behind the Access check (PLT-002); without it, `401`.
- **History:** 2026-11-30: the owner set the unarchive route's path (AC1).

### KIT-010 Hermes manages recipes through MCP tools
- **Status:** implemented
- **Delivered by:** #22 (PR #156)
- **Acceptance:**
  1. The tools `search_recipes`, `get_recipe`, `create_recipe` and `update_recipe` exist and only
     call the kitchen service.
  2. Their input is validated with the same schemas as the HTTP routes.
  3. A duplicate on `create_recipe` returns error text Hermes can relay: the existing recipe's name
     and id.

### KIT-011 Photos are uploaded through a one-time URL into R2
- **Status:** implemented
- **Delivered by:** #23
- **Acceptance:**
  1. The MCP tool `request_upload` returns `/uploads/<token>`: single use, valid for 10 minutes,
     at most 20 MB (20 x 1024 x 1024 bytes), jpeg, png or webp only. Tokens live in a D1 table.
  2. A `PUT` of the raw bytes streams them into the private R2 bucket under `kitchen/<uuid>.<ext>`
     and returns `201` with the key. The declared content type and the file's first bytes must
     agree.
  3. Refused, with nothing stored: an unknown, used or expired token (`404`), a missing length
     (`411`), a body over the limit (`413`), and a type that is not allowed or does not match the
     bytes (`415`). Only a successful upload uses the token up.
  4. The MCP tool `attach_photo` links a key to a recipe; a key that doesn't exist is refused.
     Attaching the same key to the same recipe again changes nothing; a key already on another
     recipe is refused.
- **History:** 2026-11-30: the owner chose to check the file's first bytes and to keep the link
  usable after a refused attempt (AC2, AC3); method, statuses and re-attaching were spelled out.

### KIT-012 Recipe images are served resized
- **Status:** implemented
- **Delivered by:** #24
- **Acceptance:**
  1. `GET /img/<key>?w=<width>`, with the original's key, returns the stored copy of that width
     (KIT-016) from the private R2 bucket, with long-lived cache headers. Widths: 320, 640, 960,
     1280.
  2. An unknown key gets `404`; a missing or any other width `400`.
  3. The route is behind Access, and the web worker forwards `/img/*` over the binding.
  4. While the copy is not there yet, the original is returned and is not cached.
- **History:** 2026-11-30: the owner moved resizing from the request to the background (ADR 0018,
  AC1, AC4).

### KIT-013 The menu page groups dishes by type
- **Status:** implemented
- **Delivered by:** #25 (design: `docs/design/zora/replicator-menu.html`)
- **Acceptance:**
  1. Active recipes are grouped by type in KIT-001 order; empty groups are hidden.
  2. Each dish shows its name, its servings if set and its tags; tapping it opens the recipe page
     at `/kitchen/<id>` (KIT-014; "not found" until that is built).
  3. A search box filters through KIT-008, and "halusky" finds "halušky".
  4. Easy to use on a phone screen. User content is escaped, never `{@html}`.
  5. The page shows the number of active dishes, and a course filter (all, then the KIT-001 types)
     that narrows the menu to one type.
  6. With no dishes to show, it says so; if the API fails, it shows an error without its details.
- **History:** 2026-11-30: the owner moved photos to KIT-015, dropped the design's "cooked again"
  star, and approved the design's servings, tags, dish count and course filter (AC2, AC5, AC6).

### KIT-014 The recipe page shows the dish overview and photos
- **Status:** implemented
- **Delivered by:** #26 (design: `docs/design/zora/replicator-recipe.html`)
- **Acceptance:**
  1. `/kitchen/<id>` shows the recipe's name, variant label if non-empty, type, servings if set,
     tags if set, source link if set (hostname text, `target="_blank" rel="noopener noreferrer"`), and
     active photos through KIT-012 ordered newest first (with thumbnail switching when there are
     several, and no placeholder when there are none).
  2. `GET /api/kitchen/recipes/:id` returns `photos` (`{ id, r2Key, createdAt }[]`, active photos
     only, ordered newest first). The `get_recipe` MCP tool does not return photos yet.
  3. The page includes the theme's `HermesLine` component with no text so it stays hidden until
     THM-005 is settled.
  4. An archived recipe still opens, marked archived. An unknown id shows a 404 page.
  5. Easy to use on a phone screen. Escaping only, never `{@html}`.
- **History:** 2026-12-01: scoped to the recipe page frame and overview panel (ingredients moved to
  KIT-017, steps to KIT-018), added the API photo list (newest first, MCP unchanged), hidden Hermes
  line, empty-photo rule, hostname source link, and variant label (owner's decisions on #26).

### KIT-015 The menu shows each dish's first photo
- **Status:** retired
- **Acceptance:**
  1. A dish with a photo shows its first one on the menu, through KIT-012; a dish without one shows
     no placeholder.
- **History:** 2026-12-01: retired by owner; the menu stays text-only and dish photos appear only
  on the recipe detail page (KIT-014).

### KIT-016 Attached photos are resized in the background
- **Status:** implemented
- **Delivered by:** #24
- **Acceptance:**
  1. `attach_photo` puts a resize job on a queue; it does not wait for the resizing. An upload that
     is never attached is not resized.
  2. The job stores WebP copies 320, 640, 960 and 1280 wide in the private R2 bucket, next to the
     original, which stays unchanged. A photo is never enlarged.
  3. A failed job is retried by the queue. Attaching the same photo again queues it again, and
     copies already stored are kept.

### KIT-017 The recipe page shows the ingredients table
- **Status:** implemented
- **Delivered by:** #146 (design: `docs/design/zora/replicator-recipe.html`)
- **Acceptance:**
  1. `/kitchen/<id>` shows the recipe's ingredients (`amount`, `unit`, `name`, `note`) in a table,
     without the design's mock mass total or stock verification footer.
  2. Easy to use on a phone screen. Escaping only, never `{@html}`.

### KIT-018 The recipe page shows the preparation steps
- **Status:** implemented
- **Delivered by:** #147 (design: `docs/design/zora/replicator-recipe.html`)
- **Acceptance:**
  1. `/kitchen/<id>` shows the recipe's steps in order when present.
  2. Easy to use on a phone screen. Escaping only, never `{@html}`.

### KIT-019 The recipe page offers photo upload and archive actions
- **Status:** implemented
- **Delivered by:** #147
- **Acceptance:**
  1. The owner can archive (or unarchive) the recipe from `/kitchen/<id>`. Photos are added only
     through Hermes and the one-time upload link (KIT-011), not from the browser.
  2. Archiving asks for confirmation through the browser's native confirm dialog before hiding the
     dish from the menu (ADR 0009).
- **History:** 2026-12-05: the owner decided that photos are added only through Hermes (no browser
  upload) and that archiving uses the native confirm dialog. Open questions closed.

