import { z } from "zod";
import type { EventBus, EventCatalog, ListenerFor } from "./bus";

export { createEventBus, EventRefusedError } from "./bus";
export type { EmitResult, EventBus, EventCatalog, ListenerFailure, ListenerFor } from "./bus";

/**
 * The payload of `checkin.submitted` (CHK-004). It carries the check-in's id, its day and the
 * submission time, never the answers.
 */
export const checkinSubmittedPayload = z.object({
  checkin_id: z.number().int(),
  day: z.string(),
  submitted_at: z.iso.datetime(),
});

/**
 * Every event the platform emits, with its payload schema (PLT-013 AC1). A module adds its events
 * here when it first emits one.
 */
export const eventCatalog = {
  "checkin.submitted": checkinSubmittedPayload,
} satisfies EventCatalog;

/** A listener of any catalogued event, as listed in a module's `modules.ts` entry. */
export type Listener = ListenerFor<typeof eventCatalog>;

/** The app's bus: every catalogued event, with the listed modules' listeners (`src/event-bus.ts`). */
export type AppEvents = EventBus<typeof eventCatalog>;
