import { HabitScheduleKind } from "../../enums/habit-schedule-kind";
import type { HabitScheduleDefinition } from "./schedule";
import { everyDaySchedule } from "./every-day";
import { rollingWindowSchedule } from "./rolling-window";
import { weekdaysSchedule } from "./weekdays";

/** The registry of schedule kinds (HAB-002 AC1): one map entry per kind. */
export const habitSchedules: Record<HabitScheduleKind, HabitScheduleDefinition<unknown>> = {
  [HabitScheduleKind.EveryDay]: everyDaySchedule as HabitScheduleDefinition<unknown>,
  [HabitScheduleKind.Weekdays]: weekdaysSchedule as HabitScheduleDefinition<unknown>,
  [HabitScheduleKind.RollingWindow]: rollingWindowSchedule as HabitScheduleDefinition<unknown>,
};

export type HabitScheduleParse =
  | { ok: true; kind: HabitScheduleKind; config: unknown }
  | { ok: false; field: "schedule" | "config"; message: string };

/** Checks a schedule kind and its config together (HAB-002 AC2). */
export function parseHabitSchedule(kind: unknown, config: unknown): HabitScheduleParse {
  const known = Object.values(HabitScheduleKind) as string[];
  if (typeof kind !== "string" || !known.includes(kind)) {
    return { ok: false, field: "schedule", message: "unknown schedule kind" };
  }
  const parsed = habitSchedules[kind as HabitScheduleKind].configSchema.safeParse(config);
  if (!parsed.success) {
    return { ok: false, field: "config", message: "config does not match the schedule kind" };
  }
  return { ok: true, kind: kind as HabitScheduleKind, config: parsed.data };
}
