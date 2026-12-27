import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { CharacterStat } from "../enums/character-stat";
import type { HabitKind } from "../enums/habit-kind";
import type { HabitScheduleKind } from "../enums/habit-schedule-kind";

/** One stat a habit feeds, with its multiplier (HAB-004). */
export interface XpEntry {
  stat: CharacterStat;
  weight: number;
}

/** One stat's points in an event's snapshot, decimals, negative for an untick (HAB-007, HAB-010). */
export interface EventAmount {
  stat: CharacterStat;
  amount: number;
}

/**
 * The habit's kind config (HAB-001), e.g. `{ target, unit }` for a counted habit and `{}` for yes/no.
 * Validated by the kind's own schema in `kinds/habits/` before it is stored.
 */
export type HabitKindConfig = Record<string, unknown>;

/** The habit's schedule config (HAB-002), e.g. `{ weekdays: [1, 3] }`. */
export type HabitScheduleConfig = Record<string, unknown>;

/**
 * The owner's habits (HAB-003). Nothing is deleted: a habit is archived (ADR 0009), and its past
 * events keep their reference to it, so `archived_at` is set instead of removing the row.
 */
export const habits = sqliteTable("habits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  kind: text("kind").$type<HabitKind>().notNull(),
  kindConfig: text("kind_config", { mode: "json" }).$type<HabitKindConfig>().notNull().default({}),
  schedule: text("schedule").$type<HabitScheduleKind>().notNull(),
  scheduleConfig: text("schedule_config", { mode: "json" })
    .$type<HabitScheduleConfig>()
    .notNull()
    .default({}),
  /** The XP equation (HAB-004): at least one entry, each stat at most once. */
  xpEquation: text("xp_equation", { mode: "json" }).$type<XpEntry[]>().notNull(),
  /** Empty until the icon picker (#198) exists (HAB-003 AC4). */
  icon: text("icon"),
  sortPosition: integer("sort_position").notNull().default(0),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
});

export type Habit = typeof habits.$inferSelect;
export type NewHabit = typeof habits.$inferInsert;

/**
 * One tick or untick of a habit (HAB-007). Append-only: nothing is edited or deleted (ADR 0009).
 * The day is not stored: it is derived from `occurred_at` with the 03:00 cutoff (HAB-008).
 */
export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  habitId: integer("habit_id")
    .notNull()
    .references(() => habits.id),
  /** The client's id for the event, when it sends one; a retry with the same id stores nothing (HAB-007 AC8). */
  externalId: text("external_id").unique(),
  /** The full datetime the tick happened, backfills included (HAB-007 AC9). */
  occurredAt: integer("occurred_at", { mode: "timestamp_ms" }).notNull(),
  /** Signed: +1 for a tick, -1 for an untick (HAB-007 AC3). */
  value: integer("value").notNull(),
  /** Snapshot of the points per stat, taken when recorded, so later habit edits never change it. */
  amounts: text("amounts", { mode: "json" }).$type<EventAmount[]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type HabitEvent = typeof events.$inferSelect;
export type NewHabitEvent = typeof events.$inferInsert;
