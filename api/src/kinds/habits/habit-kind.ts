import type { z } from "zod";

/**
 * One habit kind (HAB-001). Each kind validates its own JSON config and says how complete a day is,
 * from that day's event values (HAB-007).
 */
export interface HabitKindDefinition<Config> {
  readonly configSchema: z.ZodType<Config>;
  /** Completion for one day, from the sum of that day's event values, in 0..1. */
  completion(config: Config, dayValueSum: number): number;
}
