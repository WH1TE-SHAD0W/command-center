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

/**
 * Today's active habits, in the owner's order. Never throws: failures come back as `ok: false`. An
 * answer without a day and a habit list is unreachable, so a malformed body shows as an error card.
 */
export async function getToday(api: Fetcher, request: Request): Promise<TodayHabits> {
  const url = new URL("/api/habits/today", BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    const body = (await res.json()) as { day?: unknown; habits?: unknown };
    if (typeof body?.day !== "string" || !Array.isArray(body?.habits)) {
      return { ok: false, reason: "unreachable" };
    }
    return { ok: true, day: body.day, habits: body.habits as RoutineHabit[] };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/**
 * The habits the Bridge widget lists (HAB-018): the ones due today and the ones already done today,
 * in the owner's order. A weekdays or N-in-window habit ticked today is no longer due (HAB-002 AC4),
 * so it stays listed as done (the 2026-12-13 default in the spec, as the design shows it ticked).
 */
export function widgetHabits(habits: RoutineHabit[]): RoutineHabit[] {
  return habits.filter((habit) => habit.due || habit.done);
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

/** One cycle's figures (HAB-020), as `GET /api/habits/summary` answers them. */
export interface CycleFigures {
  dueSlots: number;
  doneSlots: number;
  points: number;
}

/** This cycle, and the one before it when that one has a due slot (HAB-020 AC5). */
export interface RoutineSummary {
  day: string;
  cycle: CycleFigures & { previous: CycleFigures | null };
}

export type SummaryResult = { ok: true; summary: RoutineSummary } | ({ ok: false } & ApiFailure);

const isFigures = (value: unknown): value is CycleFigures =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as CycleFigures).dueSlots === "number" &&
  typeof (value as CycleFigures).doneSlots === "number" &&
  typeof (value as CycleFigures).points === "number";

/** The cards' figures for this cycle and the one before (HAB-020). Never throws. */
export async function getSummary(api: Fetcher, request: Request): Promise<SummaryResult> {
  const url = new URL("/api/habits/summary", BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    const body = (await res.json()) as RoutineSummary;
    const previousOk = body?.cycle?.previous === null || isFigures(body?.cycle?.previous);
    if (typeof body?.day !== "string" || !isFigures(body?.cycle) || !previousOk) {
      return { ok: false, reason: "unreachable" };
    }
    return { ok: true, summary: body };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/** The done share of a cycle's due slots, in percent; null with no due slot (HAB-020 AC3). */
export function percentOf(figures: CycleFigures): number | null {
  if (figures.dueSlots === 0) return null;
  return (100 * figures.doneSlots) / figures.dueSlots;
}

/** The signed change from `previous` to `current`, rounded to `digits`, e.g. "+4.1" (HAB-020 AC5). */
export function signedChange(current: number, previous: number, digits: number): string {
  const change = Number((current - previous).toFixed(digits));
  const sign = change > 0 ? "+" : change < 0 ? "-" : "";
  return `${sign}${Math.abs(change).toFixed(digits)}`;
}

/**
 * The two cards' figures (HAB-020). A card has no figure with no due slot (AC3), and no change when
 * the cycle before has no due slot (AC5). Points are rounded only here, for display (HAB-010 AC4).
 */
export interface CardFigures {
  integrity: number | null;
  integrityChange: string | null;
  harvest: number | null;
  harvestChange: string | null;
}

export function cardFiguresOf(cycle: CycleFigures & { previous: CycleFigures | null }): CardFigures {
  const integrity = percentOf(cycle);
  const previousIntegrity = cycle.previous ? percentOf(cycle.previous) : null;
  const harvest = cycle.dueSlots === 0 ? null : Math.round(cycle.points);
  const previousHarvest = cycle.previous ? Math.round(cycle.previous.points) : null;
  return {
    integrity,
    integrityChange:
      integrity !== null && previousIntegrity !== null ? signedChange(integrity, previousIntegrity, 1) : null,
    harvest,
    harvestChange: harvest !== null && previousHarvest !== null ? signedChange(harvest, previousHarvest, 0) : null,
  };
}
