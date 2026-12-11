import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db";
import { parseHabitKind } from "../kinds/habits/habit-kinds";
import { parseHabitSchedule } from "../kinds/habits/habit-schedules";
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
import { createHabitSchema, logHabitEventSchema, updateHabitSchema } from "../validation/habits";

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
 * Records a tick (`value` +1) or an untick (`value` -1) as a new append-only event (HAB-007 AC1,
 * AC3). The event keeps a snapshot of its points per stat, taken from the habit's XP equation now
 * (HAB-007 AC2, HAB-010), so later edits never change it. The time is the given datetime, or now
 * (HAB-008 AC1). A future day and an archived or unknown habit are refused (HAB-007 AC5, AC6).
 */
export async function logHabitEvent(db: Db, habitId: number, input: unknown): Promise<HabitEvent> {
  const data = parseShape(logHabitEventSchema, input);
  const habit = await getHabit(db, habitId);
  if (habit.archivedAt) throw new HabitArchivedError(habitId);

  const now = new Date();
  const occurredAt = data.occurredAt ? new Date(data.occurredAt) : now;
  // The same future-day rule as the schema, checked again on the server (HAB-007 AC5).
  if (ownerDay(occurredAt) > ownerDay(now)) {
    throw new HabitValidationError({ occurredAt: ["a future day cannot be ticked"] });
  }

  const [created] = await db
    .insert(events)
    .values({
      habitId,
      occurredAt,
      value: data.value,
      amounts: pointsCalculation.amounts(habit.xpEquation, data.value),
    })
    .returning();
  return created;
}
