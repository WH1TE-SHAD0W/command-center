import { z } from "zod";
import type { HabitKindDefinition } from "./habit-kind";

export interface CountedConfig {
  target: number;
  unit?: string;
}

/** A counted habit has a target (1 to 1000) and an optional unit of up to 24 characters. */
export const countedKind: HabitKindDefinition<CountedConfig> = {
  configSchema: z
    .object({
      target: z.number().int().min(1).max(1000),
      unit: z.string().min(1).max(24).optional(),
    })
    .strict(),
  // A count above the target is allowed and stored; completion is capped at 1.
  completion: (config, dayValueSum) => Math.min(dayValueSum / config.target, 1),
};
