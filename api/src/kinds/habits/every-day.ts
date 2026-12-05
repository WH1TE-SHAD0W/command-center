import { z } from "zod";
import type { HabitScheduleDefinition } from "./schedule";

/** Due every day (HAB-002 AC4). */
export const everyDaySchedule: HabitScheduleDefinition<Record<string, never>> = {
  configSchema: z.object({}).strict(),
  isDue: () => true,
};
