import { z } from "zod";
import type { HabitScheduleDefinition } from "./schedule";

export interface WeekdaysConfig {
  /** ISO weekdays, Monday = 1 .. Sunday = 7; one to seven distinct days. */
  days: number[];
}

/** Due on its weekdays while not yet done that day (HAB-002 AC4). */
export const weekdaysSchedule: HabitScheduleDefinition<WeekdaysConfig> = {
  configSchema: z
    .object({
      days: z
        .array(z.number().int().min(1).max(7))
        .min(1)
        .max(7)
        .refine((days) => new Set(days).size === days.length, "days must be distinct"),
    })
    .strict(),
  isDue: (config, context) => config.days.includes(context.isoWeekday) && !context.doneToday,
};
