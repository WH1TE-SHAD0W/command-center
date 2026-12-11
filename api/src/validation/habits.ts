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
 * day is refused here and again in the service.
 */
export const logHabitEventSchema = z
  .object({
    value: z.union([z.literal(1), z.literal(-1)]),
    occurredAt: z.iso.datetime({ offset: true }).optional(),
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
