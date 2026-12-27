import type { Bindings } from "./app";
import { modules as registeredModules, type Module } from "./modules";

/**
 * One piece of scheduled work (PLT-015), the equivalent of a line in Laravel's
 * `routes/console.php`. `run` only calls the module's service (ADR 0011 rule 1).
 */
export interface ScheduleEntry {
  /** The module it belongs to. The entry runs only while that module is listed in `modules.ts`. */
  module: string;
  /** What it does, for the failure record, e.g. `sync-targets`. Never personal data. */
  name: string;
  run: (env: Bindings) => Promise<void>;
}

/**
 * Every scheduled entry, in the order they run. All of them run on the one cron trigger in
 * `wrangler.jsonc`, every 5 minutes. No module has scheduled work yet.
 */
export const schedule: readonly ScheduleEntry[] = [];

/**
 * An entry that threw. Only the module, the entry and the error's name are kept: never the
 * message, which can hold personal data.
 */
export interface ScheduleFailure {
  module: string;
  entry: string;
  error: string;
}

/**
 * Runs the entries of the listed modules one after the other, in list order. One that throws is
 * recorded and the rest still run (PLT-015).
 */
export async function runSchedule(
  env: Bindings,
  entries: readonly ScheduleEntry[] = schedule,
  moduleList: readonly Pick<Module, "name">[] = registeredModules,
): Promise<ScheduleFailure[]> {
  const listed = new Set(moduleList.map((module) => module.name));
  const failures: ScheduleFailure[] = [];
  for (const { module, name, run } of entries) {
    if (!listed.has(module)) continue;
    try {
      await run(env);
    } catch (error) {
      const errorName = error instanceof Error ? error.name : "NonError";
      failures.push({ module, entry: name, error: errorName });
      console.error(`schedule.entry_failed module=${module} entry=${name} error=${errorName}`);
    }
  }
  return failures;
}

/** Builds the worker's `scheduled()` handler. Tests pass their own entries and modules. */
export function createScheduledHandler(
  entries: readonly ScheduleEntry[] = schedule,
  moduleList: readonly Pick<Module, "name">[] = registeredModules,
) {
  return async (_controller: ScheduledController, env: Bindings): Promise<void> => {
    await runSchedule(env, entries, moduleList);
  };
}
