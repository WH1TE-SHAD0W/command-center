import { createEventBus, type AppEvents, eventCatalog } from "./events";
import { modules as registeredModules, type Module } from "./modules";

/**
 * The one place the app's event bus is built: the event catalog plus the listeners of the listed
 * modules, by default those of `modules.ts` (PLT-013 AC2). `createApp` and `createWorker` call it at
 * startup and hand the bus to every emitter: a controller reads `c.var.events`, an MCP tool reads
 * `context.events`. Emitters never import this file or `modules.ts`; that would be an import cycle.
 */
export function createAppEvents(moduleList: readonly Module[] = registeredModules): AppEvents {
  return createEventBus(eventCatalog, moduleList);
}
