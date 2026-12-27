import { z } from "zod";
import { characterStatSchema } from "../enums/character-stat";
import { habitKindSchema } from "../enums/habit-kind";
import { habitScheduleKindSchema } from "../enums/habit-schedule-kind";
import { ownerDay } from "../time/day";

/**
 * Input validation for the habits, shared by the HTTP routes and the MCP tools (HAB-005 AC1). The
 * limits are the spec's: a name of 1 to 80 characters, a description of up to 500 (HAB-003 AC3), a
 * weight that is positive and at most 100 (HAB-004 AC3). Kind and schedule configs are checked
 * against their kind in the service, because the right config depends on the kind chosen.
 */
export const HABIT_LIMITS = {
  name: 80,
  description: 500,
  weight: 100,
  externalId: 200,
} as const;

const text = (max: number) => z.string().trim().max(max);

/** One stat a habit feeds (HAB-004). The weight defaults to 1 when it is not given. */
export const xpEntrySchema = z.object({
  stat: characterStatSchema,
  weight: z.number().positive().max(HABIT_LIMITS.weight).optional(),
});

/** At least one entry, and each stat at most once (HAB-004 AC2). */
export const xpEquationSchema = z
  .array(xpEntrySchema)
  .min(1)
  .refine((entries) => new Set(entries.map((entry) => entry.stat)).size === entries.length, {
    message: "each stat may appear once",
  });

/**
 * The fields of a habit. `icon` is not here: it stays null until the picker exists (HAB-003 AC4),
 * so anything sent for it is dropped. No field has a default, so the same shape builds the partial
 * update schema; defaults are applied by the service.
 */
const habitFields = {
  name: text(HABIT_LIMITS.name).min(1),
  description: text(HABIT_LIMITS.description).nullable(),
  kind: habitKindSchema,
  kindConfig: z.record(z.string(), z.unknown()),
  schedule: habitScheduleKindSchema,
  scheduleConfig: z.record(z.string(), z.unknown()),
  xpEquation: xpEquationSchema,
  sortPosition: z.number().int(),
};

/** Creating a habit: name, kind, schedule and XP equation are required; the rest has defaults. */
export const createHabitSchema = z.object({
  name: habitFields.name,
  description: habitFields.description.optional(),
  kind: habitFields.kind,
  kindConfig: habitFields.kindConfig.optional(),
  schedule: habitFields.schedule,
  scheduleConfig: habitFields.scheduleConfig.optional(),
  xpEquation: habitFields.xpEquation,
  sortPosition: habitFields.sortPosition.optional(),
});

/** Updating a habit: only the fields given change (HAB-005 AC2). */
export const updateHabitSchema = z.object({
  name: habitFields.name.optional(),
  description: habitFields.description.optional(),
  kind: habitFields.kind.optional(),
  kindConfig: habitFields.kindConfig.optional(),
  schedule: habitFields.schedule.optional(),
  scheduleConfig: habitFields.scheduleConfig.optional(),
  xpEquation: habitFields.xpEquation.optional(),
  sortPosition: habitFields.sortPosition.optional(),
});

/**
 * Logging a tick or an untick (HAB-007 AC3, AC5, AC9). The value is +1 for a tick and -1 for an
 * untick. The time is a full datetime; when it is not given the event is taken as now. A future
 * day is refused here and again in the service. The optional external id makes a retry safe (AC8).
 */
export const logHabitEventSchema = z
  .object({
    value: z.union([z.literal(1), z.literal(-1)]),
    occurredAt: z.iso.datetime({ offset: true }).optional(),
    externalId: text(HABIT_LIMITS.externalId).min(1).optional(),
  })
  // Strict: a note or any other key is refused, since a tick has no note (HAB-007 AC7).
  .strict()
  .refine((input) => input.occurredAt === undefined || ownerDay(new Date(input.occurredAt)) <= ownerDay(new Date()), {
    message: "a future day cannot be ticked",
    path: ["occurredAt"],
  });

export type CreateHabitInput = z.input<typeof createHabitSchema>;
export type UpdateHabitInput = z.input<typeof updateHabitSchema>;
export type LogHabitEventInput = z.input<typeof logHabitEventSchema>;

/**
 * The owner's day as `YYYY-MM-DD`, a real calendar day (not 2026-02-30). The event range (HAB-014
 * AC2) is inclusive and at most `HABIT_EVENT_RANGE_DAYS` long: the limit is the spec's
 * (HAB-014 AC2), and the day format is the Default recorded in the spec (HAB-014).
 */
export const HABIT_EVENT_RANGE_DAYS = 366;

const DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

function isCalendarDay(value: string): boolean {
  if (!DAY_SHAPE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const ownerDaySchema = z.string().refine(isCalendarDay, { message: "use a real day, as YYYY-MM-DD" });

/** The events read's query: both days required, `from` not after `to`, at most the range limit. */
export const habitEventRangeSchema = z
  .object({ from: ownerDaySchema, to: ownerDaySchema })
  .superRefine((range, ctx) => {
    if (!isCalendarDay(range.from) || !isCalendarDay(range.to)) return;
    if (range.from > range.to) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "to is before from" });
      return;
    }
    const days = (Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / MS_PER_DAY + 1;
    if (days > HABIT_EVENT_RANGE_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: `the range is longer than ${HABIT_EVENT_RANGE_DAYS} days`,
      });
    }
  });

export type HabitEventRange = z.infer<typeof habitEventRangeSchema>;

/** The manual order (HAB-017 AC1): habit ids, each at most once. The service checks the set. */
export const reorderHabitsSchema = z
  .object({ ids: z.array(z.number().int().positive()) })
  .strict()
  .refine((input) => new Set(input.ids).size === input.ids.length, {
    message: "each id may appear once",
    path: ["ids"],
  });
