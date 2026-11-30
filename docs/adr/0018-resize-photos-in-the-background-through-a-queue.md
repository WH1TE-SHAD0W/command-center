# 0018. Resize photos once, in the background, through a Cloudflare Queue

- **Status:** Accepted
- **Date:** 2026-11-30
- **Source:** Owner's decisions on 2026-11-30; KIT-012 and KIT-016 (`docs/specs/kitchen.md`);
  changes the resizing part of ADR 0008

## Context
ADR 0008 had the API resize an image each time it was requested, relying on a cache to stay cheap.
The owner wants the resizing done by the API worker asynchronously instead.

## Decision
When a photo is attached to a recipe, the API puts a message on a Cloudflare Queue. The API worker
consumes it, resizes the original with the **Images binding** to WebP copies 320, 640, 960 and 1280
wide, and stores them in the private R2 bucket next to the original. `/img/<key>?w=` serves a
stored copy, or the original while the copy is not there yet. The original is kept unchanged.

Everything else in ADR 0008 stands: the bucket is private, only the API worker reads and writes it,
images go through Access, widths are a fixed list and nothing is deleted.

## Consequences
- Easy: viewing a photo only reads R2. A failed resize is retried by the queue.
- Hard: the API worker needs an `images` and a `queues` binding, and the queue
  `command-center-photo-resize` has to exist before it deploys. Each attached photo stores five
  objects. A photo whose retries run out keeps being served at full size until it is attached again.
- The free Images plan caps transformations per month.

## Verification
Tests run the consumer against Wrangler's local Images and R2. Not measured on Cloudflare.

## Alternatives considered
- **Resize on every request** (ADR 0008): no queue, but each uncached view decodes the original.
- **`waitUntil` after the response:** no new resource, but a failed resize is not retried.
- **A resizing library inside the worker:** no Images binding, but large photos are very likely
  over the free plan's CPU limit.
