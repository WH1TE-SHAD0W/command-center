import { and, asc, eq, gte, isNull, lt } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db";
import type { HabitKind } from "../enums/habit-kind";
import type { HabitScheduleKind } from "../enums/habit-schedule-kind";
import { habitKinds, parseHabitKind } from "../kinds/habits/habit-kinds";
import { habitSchedules, parseHabitSchedule } from "../kinds/habits/habit-schedules";
import { pointsCalculation } from "../kinds/habits/points";
import {
  events,
  habits,
  type Habit,
  type HabitEvent,
  type HabitKindConfig,
  type HabitScheduleConfig,
  type XpEntry,
} from "../schema/habits";
import { ownerDay } from "../time/day";
import {
  createHabitSchema,
  habitEventRangeSchema,
  logHabitEventSchema,
  reorderHabitsSchema,
  updateHabitSchema,
} from "../validation/habits";

/** The habits' logic, and the only place that queries their table (ADR 0011). */

/** Invalid input, as messages per field. The input is never echoed back. */
export class HabitValidationError extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super("invalid habit input");
    this.name = "HabitValidationError";
  }
}

/** A tick or untick of an archived habit is refused (HAB-006 AC2). The id is all it carries. */
export class HabitArchivedError extends Error {
  constructor(readonly id: number) {
    super("habit is archived");
    this.name = "HabitArchivedError";
  }
}

/** An unknown id (HAB-005 AC3). The id is the only thing it carries. */
export class HabitNotFoundError extends Error {
  constructor(readonly id: number) {
    super("habit not found");
    this.name = "HabitNotFoundError";
  }
}

type Fields = Record<string, string[]>;

function addField(fields: Fields, field: string, message: string) {
  (fields[field] ??= []).push(message);
}

/** Checks the shape of the input with zod and returns the parsed value, or the field errors. */
function parseShape<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Fields = {};
  for (const issue of parsed.error.issues) {
    addField(fields, issue.path.length > 0 ? issue.path.join(".") : "input", issue.message);
  }
  throw new HabitValidationError(fields);
}

/**
 * Checks the kind and schedule together with their configs (HAB-001 AC4, HAB-002 AC2). Returns the
 * normalised configs, or throws with the field errors.
 */
function checkKindAndSchedule(
  kind: unknown,
  kindConfig: unknown,
  schedule: unknown,
  scheduleConfig: unknown,
): { kindConfig: HabitKindConfig; scheduleConfig: HabitScheduleConfig } {
  const fields: Fields = {};
  const kindResult = parseHabitKind(kind, kindConfig);
  const scheduleResult = parseHabitSchedule(schedule, scheduleConfig);
  if (!kindResult.ok) {
    addField(fields, kindResult.field === "config" ? "kindConfig" : "kind", kindResult.message);
  }
  if (!scheduleResult.ok) {
    addField(fields, scheduleResult.field === "config" ? "scheduleConfig" : "schedule", scheduleResult.message);
  }
  if (!kindResult.ok || !scheduleResult.ok) throw new HabitValidationError(fields);
  return {
    kindConfig: kindResult.config as HabitKindConfig,
    scheduleConfig: scheduleResult.config as HabitScheduleConfig,
  };
}

/** The XP equation as stored: every entry has its weight, defaulting to 1 (HAB-004 AC2). */
function withDefaultWeights(entries: { stat: XpEntry["stat"]; weight?: number }[]): XpEntry[] {
  return entries.map((entry) => ({ stat: entry.stat, weight: entry.weight ?? 1 }));
}

/**
 * Creates a habit (HAB-005 AC1). Duplicate names are allowed (HAB-003 AC2). The icon is left null
 * (HAB-003 AC4).
 */
export async function createHabit(db: Db, input: unknown): Promise<Habit> {
  const data = parseShape(createHabitSchema, input);
  const configs = checkKindAndSchedule(
    data.kind,
    data.kindConfig ?? {},
    data.schedule,
    data.scheduleConfig ?? {},
  );
  const [created] = await db
    .insert(habits)
    .values({
      name: data.name,
      description: data.description ?? null,
      kind: data.kind,
      kindConfig: configs.kindConfig,
      schedule: data.schedule,
      scheduleConfig: configs.scheduleConfig,
      xpEquation: withDefaultWeights(data.xpEquation),
      sortPosition: data.sortPosition ?? 0,
    })
    .returning();
  return created;
}

/** Every habit, archived and irregular ones included, in the owner's order (HAB-013 AC1). */
export async function listHabits(db: Db): Promise<Habit[]> {
  return db.query.habits.findMany({ orderBy: [asc(habits.sortPosition), asc(habits.id)] });
}

/** One habit by id, archived ones included (HAB-006 AC2). */
export async function getHabit(db: Db, id: number): Promise<Habit> {
  const row = await db.query.habits.findFirst({ where: eq(habits.id, id) });
  if (!row) throw new HabitNotFoundError(id);
  return row;
}

/**
 * Changes only the fields given, and re-validates the habit as it will be stored (HAB-005 AC2).
 * Changing the kind or schedule without its config is refused when the old config does not fit the
 * new kind. `updated_at` moves on every write.
 */
export async function updateHabit(db: Db, id: number, input: unknown): Promise<Habit> {
  const current = await getHabit(db, id);
  const data = parseShape(updateHabitSchema, input);

  const kind = data.kind ?? current.kind;
  const schedule = data.schedule ?? current.schedule;
  const configs = checkKindAndSchedule(
    kind,
    data.kindConfig ?? current.kindConfig,
    schedule,
    data.scheduleConfig ?? current.scheduleConfig,
  );

  const changes: Partial<typeof habits.$inferInsert> = {};
  if (data.name !== undefined) changes.name = data.name;
  if (data.description !== undefined) changes.description = data.description;
  if (data.kind !== undefined) changes.kind = data.kind;
  if (data.kindConfig !== undefined || data.kind !== undefined) changes.kindConfig = configs.kindConfig;
  if (data.schedule !== undefined) changes.schedule = data.schedule;
  if (data.scheduleConfig !== undefined || data.schedule !== undefined) {
    changes.scheduleConfig = configs.scheduleConfig;
  }
  if (data.xpEquation !== undefined) changes.xpEquation = withDefaultWeights(data.xpEquation);
  if (data.sortPosition !== undefined) changes.sortPosition = data.sortPosition;

  if (Object.keys(changes).length === 0) return current;
  const [updated] = await db.update(habits).set(changes).where(eq(habits.id, id)).returning();
  return updated;
}

/**
 * Archives a habit (HAB-006 AC1). Archiving an archived habit is harmless and keeps the first
 * `archived_at`. Nothing is deleted, and there is no way to unarchive (HAB-006 AC4).
 */
export async function archiveHabit(db: Db, id: number): Promise<Habit> {
  const current = await getHabit(db, id);
  if (current.archivedAt) return current;
  // Only an active row is written, so two archives that race keep the first archived_at.
  const [archived] = await db
    .update(habits)
    .set({ archivedAt: new Date() })
    .where(and(eq(habits.id, id), isNull(habits.archivedAt)))
    .returning();
  return archived ?? (await getHabit(db, id));
}

/**
 * The event already stored under this external id, if any. The same habit and value make it a retry;
 * anything else is another event reusing the id, which is refused so no tick is lost unnoticed
 * (HAB-007 AC8).
 */
async function findRetriedEvent(
  db: Db,
  externalId: string,
  habitId: number,
  value: number,
): Promise<HabitEvent | undefined> {
  const stored = await db.query.events.findFirst({ where: eq(events.externalId, externalId) });
  if (stored && (stored.habitId !== habitId || stored.value !== value)) {
    throw new HabitValidationError({ externalId: ["already used for another event"] });
  }
  return stored;
}

/**
 * Records a tick (`value` +1) or an untick (`value` -1) as a new append-only event (HAB-007 AC1,
 * AC3). The event keeps a snapshot of its points per stat, taken from the habit's XP equation now
 * (HAB-007 AC2, HAB-010), so later edits never change it. The time is the given datetime, or now
 * (HAB-008 AC1). A future day and an archived or unknown habit are refused (HAB-007 AC5, AC6). A
 * retry with the same external id stores nothing and returns the original event, even when the habit
 * was archived in between (HAB-007 AC8).
 */
export async function logHabitEvent(
  db: Db,
  habitId: number,
  input: unknown,
  now: Date = new Date(),
): Promise<HabitEvent> {
  const data = parseShape(logHabitEventSchema, input);
  if (data.externalId !== undefined) {
    const original = await findRetriedEvent(db, data.externalId, habitId, data.value);
    if (original) return original;
  }
  const habit = await getHabit(db, habitId);
  if (habit.archivedAt) throw new HabitArchivedError(habitId);

  const occurredAt = data.occurredAt ? new Date(data.occurredAt) : now;
  // The same future-day rule as the schema, checked again on the server (HAB-007 AC5).
  if (ownerDay(occurredAt) > ownerDay(now)) {
    throw new HabitValidationError({ occurredAt: ["a future day cannot be ticked"] });
  }

  const [created] = await db
    .insert(events)
    .values({
      habitId,
      externalId: data.externalId ?? null,
      occurredAt,
      value: data.value,
      amounts: pointsCalculation.amounts(habit.xpEquation, data.value),
    })
    // A retry that raced this one already stored the event: the unique index keeps a single row.
    .onConflictDoNothing({ target: events.externalId })
    .returning();
  if (created) return created;
  const raced =
    data.externalId === undefined ? undefined : await findRetriedEvent(db, data.externalId, habitId, data.value);
  if (!raced) throw new Error("habit event could not be stored");
  return raced;
}

/** One active habit for one owner's day: its tick state and whether it is due (HAB-009 AC1). */
export interface DayHabit {
  id: number;
  name: string;
  description: string | null;
  kind: HabitKind;
  kindConfig: HabitKindConfig;
  schedule: HabitScheduleKind;
  sortPosition: number;
  /** The sum of the day's event values: a tick is +1, an untick -1 (HAB-007 AC3). */
  count: number;
  /** The kind's completion for the day, 0..1 (HAB-001 AC3). */
  completion: number;
  /** Not ticked, done, or counted against the target: done once the completion reaches 1. */
  done: boolean;
  /** Due by the schedule (HAB-002 AC4). Says nothing about a miss: nothing is ever missed (HAB-009 AC2). */
  due: boolean;
}

const MS_PER_DAY = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The ISO weekday (Monday = 1 .. Sunday = 7) of a `YYYY-MM-DD` day. */
function isoWeekdayOf(day: string): number {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** The `YYYY-MM-DD` day `days` days away (negative: before). Calendar arithmetic only. */
function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Every active habit for one owner's day, in manual order, each with its tick state and its due
 * flag (HAB-009 AC1, HAB-002 AC4). Archived habits are left out (HAB-006 AC2). Nothing is marked
 * missed (HAB-009 AC2). The day's events come from the ledger in one range read; the owner's day
 * of each event is derived with the 03:00 cutoff (HAB-008), so a rolling window counts back from
 * the given day and never past it.
 */
export async function listHabitsForDay(db: Db, day: string): Promise<DayHabit[]> {
  if (!DAY_PATTERN.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) {
    throw new HabitValidationError({ day: ["a day must be YYYY-MM-DD"] });
  }

  const active = await db
    .select()
    .from(habits)
    .where(isNull(habits.archivedAt))
    .orderBy(asc(habits.sortPosition), asc(habits.id));
  if (active.length === 0) return [];

  // The longest trailing window any active schedule counts over, so one range read covers them all.
  const longest = Math.max(
    1,
    ...active.map((habit) => habitSchedules[habit.schedule].windowDays?.(habit.scheduleConfig) ?? 1),
  );
  // An owner's day X lies within [X 02:00 UTC, X+1 03:00 UTC), so these bounds cover every window
  // day; the exact owner's day is then checked per event.
  const from = new Date(Date.parse(`${shiftDay(day, -(longest - 1))}T00:00:00Z`));
  const until = new Date(Date.parse(`${shiftDay(day, 2)}T00:00:00Z`));
  const rows = await db
    .select()
    .from(events)
    .where(and(gte(events.occurredAt, from), lt(events.occurredAt, until)));

  // habit id -> owner's day -> sum of the values (HAB-007 AC3).
  const sums = new Map<number, Map<string, number>>();
  for (const row of rows) {
    const perDay = sums.get(row.habitId) ?? new Map<string, number>();
    const eventDay = ownerDay(row.occurredAt);
    perDay.set(eventDay, (perDay.get(eventDay) ?? 0) + row.value);
    sums.set(row.habitId, perDay);
  }

  return active.map((habit) => {
    const perDay = sums.get(habit.id) ?? new Map<string, number>();
    const count = perDay.get(day) ?? 0;
    const completion = habitKinds[habit.kind].completion(habit.kindConfig, count);
    const done = completion >= 1;

    const schedule = habitSchedules[habit.schedule];
    const window = schedule.windowDays?.(habit.scheduleConfig) ?? 1;
    let netCountInWindow = 0;
    for (let back = 0; back < window; back++) {
      netCountInWindow += perDay.get(shiftDay(day, -back)) ?? 0;
    }
    const due = schedule.isDue(habit.scheduleConfig, {
      isoWeekday: isoWeekdayOf(day),
      doneToday: done,
      netCountInWindow,
    });

    return {
      id: habit.id,
      name: habit.name,
      description: habit.description,
      kind: habit.kind,
      kindConfig: habit.kindConfig,
      schedule: habit.schedule,
      sortPosition: habit.sortPosition,
      count,
      completion,
      done,
      due,
    };
  });
}

/** Today's list: the owner's day of the given instant, with the 03:00 cutoff (HAB-008 AC1). */
export async function listTodayHabits(db: Db, now: Date = new Date()): Promise<{ day: string; habits: DayHabit[] }> {
  const day = ownerDay(now);
  return { day, habits: await listHabitsForDay(db, day) };
}

/** Every active habit in the owner's order (HAB-006 AC2). Archived habits are left out by default. */
export async function listActiveHabits(db: Db): Promise<Habit[]> {
  return db.query.habits.findMany({
    where: isNull(habits.archivedAt),
    orderBy: [asc(habits.sortPosition), asc(habits.id)],
  });
}

/**
 * Sets the manual order of the active habits (HAB-017 AC1, HAB-014 AC1). The input must list every
 * active habit exactly once, and the sort positions then follow that order; anything else is
 * refused as invalid input. Rows are written one at a time, so a failure midway leaves the order
 * partly set, and sending the same list again repairs it.
 */
export async function reorderHabits(db: Db, input: unknown): Promise<Habit[]> {
  const data = parseShape(reorderHabitsSchema, input);
  const active = await listActiveHabits(db);
  const positions = new Map(active.map((habit) => [habit.id, habit.sortPosition]));
  const listsEveryActive =
    data.ids.length === positions.size && data.ids.every((id) => positions.has(id));
  if (!listsEveryActive) {
    throw new HabitValidationError({ ids: ["list every active habit exactly once"] });
  }
  for (const [position, id] of data.ids.entries()) {
    if (positions.get(id) === position) continue;
    await db.update(habits).set({ sortPosition: position }).where(eq(habits.id, id));
  }
  return listActiveHabits(db);
}

/**
 * The events of one habit whose owner's day lies in the inclusive range, oldest first (HAB-014
 * AC1). The range is checked first (HAB-014 AC2, AC3), then the habit: an unknown id is not found.
 * An archived habit keeps its events (HAB-006 AC3). The owner's day is derived from each event's
 * datetime (HAB-008), so the read is widened by a day on each side and each event is checked.
 */
export async function listHabitEvents(db: Db, habitId: number, input: unknown): Promise<HabitEvent[]> {
  const range = parseShape(habitEventRangeSchema, input);
  await getHabit(db, habitId);
  const from = new Date(`${range.from}T00:00:00Z`);
  const until = new Date(Date.parse(`${shiftDay(range.to, 2)}T00:00:00Z`));
  const rows = await db
    .select()
    .from(events)
    .where(
      and(eq(events.habitId, habitId), gte(events.occurredAt, from), lt(events.occurredAt, until)),
    )
    .orderBy(asc(events.occurredAt), asc(events.id));
  return rows.filter((row) => {
    const day = ownerDay(row.occurredAt);
    return day >= range.from && day <= range.to;
  });
}

/** The length of one cycle of the Routines cards, in owner's days (HAB-020 AC1, AC2). */
const CYCLE_DAYS = 30;

/** One cycle's figures (HAB-020): due slots, the done ones, and the points the cycle's events earned. */
export interface CycleFigures {
  dueSlots: number;
  doneSlots: number;
  points: number;
}

/**
 * The Routines cards' figures (HAB-020): this cycle, and the one before it when that one has a due
 * slot (AC5). `previous` is null otherwise.
 */
export interface RoutineSummary {
  day: string;
  cycle: CycleFigures & { previous: CycleFigures | null };
}

/** A habit has a due slot on a day from its creation day, up to its archive day (HAB-006). */
function hasSlotOn(habit: Habit, day: string): boolean {
  if (day < ownerDay(habit.createdAt)) return false;
  return !habit.archivedAt || day < ownerDay(habit.archivedAt);
}

/**
 * The Routines cards' figures (HAB-020). A due slot is a habit's day on which it is due at the start
 * of the day: its schedule decides with the trailing window ending the day before (HAB-002 AC4),
 * and nothing ticked that day counts yet. A slot is done when that day's completion reaches 1
 * (HAB-001). Points are the stored amounts of every event in the cycle, archived habits included
 * (HAB-010). The cycle is the 30 days up to today; the previous one is the 30 days before it. Nothing
 * is stored: one read covers both cycles.
 */
export async function routineSummary(db: Db, now: Date = new Date()): Promise<RoutineSummary> {
  const today = ownerDay(now);
  const cycleStart = shiftDay(today, -(CYCLE_DAYS - 1));
  const previousStart = shiftDay(today, -(2 * CYCLE_DAYS - 1));
  // A slot's trailing window reaches back up to 30 days before the first day counted.
  const readFrom = shiftDay(previousStart, -30);

  const allHabits = await db.select().from(habits);
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        gte(events.occurredAt, new Date(`${readFrom}T00:00:00Z`)),
        lt(events.occurredAt, new Date(`${shiftDay(today, 2)}T00:00:00Z`)),
      ),
    );

  // habit id -> owner's day -> sum of the values; owner's day -> points earned (HAB-007 AC3, HAB-010).
  const valuesByHabit = new Map<number, Map<string, number>>();
  const pointsByDay = new Map<string, number>();
  for (const row of rows) {
    const day = ownerDay(row.occurredAt);
    const perDay = valuesByHabit.get(row.habitId) ?? new Map<string, number>();
    perDay.set(day, (perDay.get(day) ?? 0) + row.value);
    valuesByHabit.set(row.habitId, perDay);
    const earned = row.amounts.reduce((sum, entry) => sum + entry.amount, 0);
    pointsByDay.set(day, (pointsByDay.get(day) ?? 0) + earned);
  }

  const figuresBetween = (from: string, to: string): CycleFigures => {
    const figures: CycleFigures = { dueSlots: 0, doneSlots: 0, points: 0 };
    for (let day = from; day <= to; day = shiftDay(day, 1)) {
      figures.points += pointsByDay.get(day) ?? 0;
      for (const habit of allHabits) {
        if (!hasSlotOn(habit, day)) continue;
        const perDay = valuesByHabit.get(habit.id) ?? new Map<string, number>();
        const schedule = habitSchedules[habit.schedule];
        const window = schedule.windowDays?.(habit.scheduleConfig) ?? 1;
        let netCountInWindow = 0;
        for (let back = 1; back <= window; back++) {
          netCountInWindow += perDay.get(shiftDay(day, -back)) ?? 0;
        }
        const due = schedule.isDue(habit.scheduleConfig, {
          isoWeekday: isoWeekdayOf(day),
          doneToday: false,
          netCountInWindow,
        });
        if (!due) continue;
        figures.dueSlots += 1;
        const completion = habitKinds[habit.kind].completion(habit.kindConfig, perDay.get(day) ?? 0);
        if (completion >= 1) figures.doneSlots += 1;
      }
    }
    return figures;
  };

  const current = figuresBetween(cycleStart, today);
  const earlier = figuresBetween(previousStart, shiftDay(cycleStart, -1));
  return { day: today, cycle: { ...current, previous: earlier.dueSlots > 0 ? earlier : null } };
}
