import type { HabitKind } from "../../../api/src/enums/habit-kind";
import type { HabitScheduleKind } from "../../../api/src/enums/habit-schedule-kind";
import { BINDING_BASE_URL, forwardedHeaders, type ApiFailure } from "./api";

/**
 * The Routines page's data (HAB-015, HAB-009): today's active habits, and logging a tick or an
 * untick (HAB-007). Reads and writes go over the binding; the browser never reaches the API.
 */

/** One active habit for today, as `GET /api/habits/today` lists it (HAB-009 AC1). */
export interface RoutineHabit {
  id: number;
  name: string;
  description: string | null;
  kind: `${HabitKind}`;
  kindConfig: { target?: number; unit?: string };
  schedule: `${HabitScheduleKind}`;
  sortPosition: number;
  /** The sum of today's event values: a tick is +1, an untick -1. */
  count: number;
  completion: number;
  done: boolean;
  /** Due by the schedule (HAB-002 AC4). Nothing is ever marked missed (HAB-009 AC2). */
  due: boolean;
}

export type TodayHabits =
  | { ok: true; day: string; habits: RoutineHabit[] }
  | ({ ok: false } & ApiFailure);

/** Today's active habits, in the owner's order. Never throws: failures come back as `ok: false`. */
export async function getToday(api: Fetcher, request: Request): Promise<TodayHabits> {
  const url = new URL("/api/habits/today", BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    const body = (await res.json()) as { day: string; habits: RoutineHabit[] };
    return { ok: true, day: body.day, habits: body.habits };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

export type TickOutcome = { ok: true } | ({ ok: false } & ApiFailure);

/**
 * Logs a tick (+1) or an untick (-1) for a habit, at the current time, so it lands on today
 * (HAB-007 AC3, HAB-008). Never throws: failures come back as `ok: false`.
 */
export async function logTick(
  api: Fetcher,
  request: Request,
  habitId: number,
  value: 1 | -1,
): Promise<TickOutcome> {
  const url = new URL(`/api/habits/${habitId}/events`, BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), {
      method: "POST",
      headers: { ...forwardedHeaders(request), "content-type": "application/json" },
      body: JSON.stringify({ value }),
    });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    return { ok: true };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/** Done and total habits for the page's summary (HAB-009 AC1). */
export function summarise(habits: RoutineHabit[]): { done: number; total: number } {
  return { done: habits.filter((habit) => habit.done).length, total: habits.length };
}

/** A counted habit's progress for today, or null for a yes/no habit (HAB-001 AC2). */
export function progressOf(
  habit: RoutineHabit,
): { count: number; target: number; unit?: string } | null {
  if (habit.kind !== "counted" || habit.kindConfig.target === undefined) return null;
  return { count: habit.count, target: habit.kindConfig.target, unit: habit.kindConfig.unit };
}
