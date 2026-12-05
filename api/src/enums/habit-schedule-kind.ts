import { z } from "zod";

/** The habit schedule kinds (HAB-002). Adding a kind is one new file in `kinds/habits/` plus one map entry. */
export enum HabitScheduleKind {
  EveryDay = "every_day",
  Weekdays = "weekdays",
  RollingWindow = "rolling_window",
}

export const habitScheduleKindSchema = z.enum(HabitScheduleKind);
