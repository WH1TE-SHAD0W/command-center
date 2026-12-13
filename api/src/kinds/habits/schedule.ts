import type { z } from "zod";

/** Everything a schedule needs to decide whether a habit is due today (HAB-002 AC4). */
export interface DueContext {
  /** ISO weekday of the owner's day, Monday = 1 .. Sunday = 7 (weeks are not used; windows are rolling). */
  isoWeekday: number;
  /** Whether the habit already has a net completion today. */
  doneToday: boolean;
  /** Net event count in the trailing window, counting today. Used by rolling-window schedules only. */
  netCountInWindow: number;
}

/** One schedule kind (HAB-002). Its config lives in the habit row as JSON. */
export interface HabitScheduleDefinition<Config> {
  readonly configSchema: z.ZodType<Config>;
  isDue(config: Config, context: DueContext): boolean;
  /**
   * The trailing window in days, counted back from the day, that `netCountInWindow` covers. Only
   * rolling-window schedules give one; the others count the day alone (HAB-009).
   */
  windowDays?(config: Config): number;
}
