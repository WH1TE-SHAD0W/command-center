import { z } from "zod";

/**
 * Input validation for the check-ins, shared by the service and the MCP tools (CHK-005). The limits are the
 * owner's (CHK-002 AC5) and the defaults recorded in the check-ins spec: an external id of 1 to 200
 * characters, a question that is not blank, and an answer that may be empty.
 */
export const CHECKIN_LIMITS = {
  answers: 20,
  text: 2000,
  externalId: 200,
} as const;

/**
 * The owner's reads (CHK-006). A day is `YYYY-MM-DD` and must be a real calendar day. A range is
 * inclusive and at most `CHECKIN_RANGE_DAYS` days long (CHK-006 Default: 366).
 */
export const CHECKIN_RANGE_DAYS = 366;

const DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/** True when `value` names a day that exists, e.g. not 2026-02-30. */
export function isCalendarDay(value: string): boolean {
  if (!DAY_SHAPE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Whole days from `from` to `to`, both as `YYYY-MM-DD` (inclusive ends are the caller's concern). */
function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = to.split("-").map(Number) as [number, number, number];
  return (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / MS_PER_DAY;
}

export const daySchema = z
  .string()
  .refine(isCalendarDay, { message: "use a real day, as YYYY-MM-DD" });

/** The list route's query: both dates required, `from` not after `to`, at most the range limit. */
export const checkinRangeSchema = z
  .object({ from: daySchema, to: daySchema })
  .superRefine((range, ctx) => {
    if (!isCalendarDay(range.from) || !isCalendarDay(range.to)) return;
    if (range.from > range.to) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "to is before from" });
    } else if (daysBetween(range.from, range.to) + 1 > CHECKIN_RANGE_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: `the range is longer than ${CHECKIN_RANGE_DAYS} days`,
      });
    }
  });

export type CheckinRange = z.infer<typeof checkinRangeSchema>;

/**
 * A strict object whose refusal of an unknown key does not name the key, as zod's own message does.
 * A malformed call can carry the owner's words there (`{ "<question>": "<answer>" }`), and the
 * message goes back to the caller (CHK-002 AC4).
 */
const strictInput = <S extends z.ZodRawShape>(shape: S) =>
  z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys" ? "has a field that is not accepted" : undefined,
  });

/** One question and its answer, both plain strings (CHK-002 AC5). Unknown keys are refused. */
export const checkinAnswerSchema = strictInput({
  question: z
    .string()
    .max(CHECKIN_LIMITS.text)
    .refine((question) => question.trim().length > 0, { message: "must not be blank" }),
  answer: z.string().max(CHECKIN_LIMITS.text),
});

/** The whole list, with the same limits for a submit and an update (CHK-005 AC1). */
const answersSchema = z.array(checkinAnswerSchema).min(1).max(CHECKIN_LIMITS.answers);

/**
 * The submit input (CHK-002 AC1). Unknown keys are refused, so habit ticks cannot be sent with a
 * check-in (HAB-012 is retired). `day` is optional: without it the API works the day out (CHK-003).
 */
export const submitCheckinSchema = strictInput({
  externalId: z.string().trim().min(1).max(CHECKIN_LIMITS.externalId),
  answers: answersSchema,
  day: z
    .string()
    .regex(DAY_SHAPE, { message: "must be a day as YYYY-MM-DD" })
    .refine(isCalendarDay, { message: "must be a real calendar day" })
    .optional(),
});

export type SubmitCheckinInput = z.input<typeof submitCheckinSchema>;

/**
 * The update input (CHK-005): the check-in's id and the whole new answer list. The day, the external
 * id and `submitted_at` cannot be changed, so they are refused as unknown keys.
 */
export const updateCheckinSchema = strictInput({
  id: z.number().int().positive(),
  answers: answersSchema,
});
