import type { EventCatalog, ListenerFor } from "./bus";

export { createEventBus, EventRefusedError } from "./bus";
export type { EmitResult, EventBus, EventCatalog, ListenerFailure, ListenerFor } from "./bus";

/**
 * Every event the platform emits, with its payload schema (PLT-013 AC1). A module adds its events
 * here when it first emits one. None exist yet.
 */
export const eventCatalog = {} satisfies EventCatalog;

/** The names a listener can subscribe to. */
export type EventName = keyof typeof eventCatalog & string;

/** A listener of any catalogued event, as listed in a module's `modules.ts` entry. */
export type Listener = ListenerFor<typeof eventCatalog>;
