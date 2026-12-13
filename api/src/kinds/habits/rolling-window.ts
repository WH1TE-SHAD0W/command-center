import { z } from "zod";
import type { HabitScheduleDefinition } from "./schedule";

export interface RollingWindowConfig {
  /** The rolling window in days, counted back from today: 7 or 30. */
  window: 7 | 30;
  /** N events within the window, from 1 up to the window length. */
  n: number;
}

/** Due while its net event count in the trailing window, counting today, is below N (HAB-002 AC4). */
export const rollingWindowSchedule: HabitScheduleDefinition<RollingWindowConfig> = {
  configSchema: z
    .object({
      window: z.union([z.literal(7), z.literal(30)]),
      n: z.number().int().min(1),
    })
    .strict()
    .refine((config) => config.n <= config.window, "n must not exceed the window"),
  windowDays: (config) => config.window,
  isDue: (config, context) => context.netCountInWindow < config.n,
};
