import type { z } from "zod";

/**
 * Every event name (dotted, e.g. `habit.event`) mapped to the zod schema of its payload. The payload
 * type is declared per event, so emitting and listening are typed (PLT-013 AC1).
 */
export type EventCatalog = Record<string, z.ZodType>;

/** A listener for one event; its `handle` gets the payload type that event declares. */
export type ListenerFor<C extends EventCatalog> = {
  [N in keyof C & string]: {
    event: N;
    handle: (payload: z.output<C[N]>) => void | Promise<void>;
  };
}[keyof C & string];

/** The part of a `modules.ts` entry that the dispatcher reads (PLT-013 AC6). */
export interface ListeningModule<C extends EventCatalog> {
  name: string;
  listeners?: readonly ListenerFor<C>[];
}

/**
 * A listener that threw. Only the module, the event and the error's name are kept: never the
 * message, which can hold personal data.
 */
export interface ListenerFailure {
  module: string;
  event: string;
  error: string;
}

export interface EmitResult {
  failures: ListenerFailure[];
}

export interface EventBus<C extends EventCatalog> {
  /** Validates the payload, then awaits every listener of the event in registration order. */
  emit<N extends keyof C & string>(event: N, payload: z.input<C[N]>): Promise<EmitResult>;
}

/**
 * Thrown before any listener runs when the event is not in the catalog or its payload has the wrong
 * shape (PLT-013 AC1). The message names neither the event nor the payload.
 */
export class EventRefusedError extends Error {
  constructor() {
    super("event refused");
    this.name = "EventRefusedError";
  }
}

/**
 * Builds the dispatcher from the catalog and the listed modules, in list order (PLT-013 AC2). A
 * listener for an event that is not in the catalog is a startup error.
 */
export function createEventBus<C extends EventCatalog>(
  catalog: C,
  modules: readonly ListeningModule<C>[],
): EventBus<C> {
  const registered = new Map<string, { module: string; handle: (payload: unknown) => unknown }[]>();
  for (const module of modules) {
    for (const listener of module.listeners ?? []) {
      if (!Object.hasOwn(catalog, listener.event)) {
        throw new Error(`module ${module.name} listens to an event that is not in the catalog`);
      }
      const list = registered.get(listener.event) ?? [];
      list.push({ module: module.name, handle: listener.handle as (payload: unknown) => unknown });
      registered.set(listener.event, list);
    }
  }

  return {
    async emit(event, payload) {
      const schema: z.ZodType | undefined = Object.hasOwn(catalog, event)
        ? (catalog as EventCatalog)[event]
        : undefined;
      if (!schema) throw new EventRefusedError();
      const parsed = schema.safeParse(payload);
      if (!parsed.success) throw new EventRefusedError();

      const failures: ListenerFailure[] = [];
      for (const { module, handle } of registered.get(event) ?? []) {
        try {
          await handle(parsed.data);
        } catch (error) {
          // The emitter already wrote its data and D1 cannot roll back, so the failure is recorded
          // and the rest still run (PLT-013 AC5). Ids and the error name only, no message.
          const name = error instanceof Error ? error.name : "NonError";
          failures.push({ module, event, error: name });
          console.error(`event.listener_failed event=${event} module=${module} error=${name}`);
        }
      }
      return { failures };
    },
  };
}
