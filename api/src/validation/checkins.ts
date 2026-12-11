import { z } from "zod";

/**
 * Input validation for the check-ins, shared by the MCP tools (CHK-005). The limits are the
 * owner's (CHK-002 AC5) and the defaults recorded in the check-ins spec: an external id of 1 to 200
 * characters, a question that is not blank, and an answer that may be empty.
 */
export const CHECKIN_LIMITS = {
  answers: 20,
  text: 2000,
  externalId: 200,
} as const;

const DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** A `YYYY-MM-DD` string that is a real calendar day (2026-02-30 is refused). */
function isRealDay(day: string): boolean {
  const [year, month, date] = day.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === date
  );
}

/** One question and its answer, both plain strings (CHK-002 AC5). Unknown keys are refused. */
export const checkinAnswerSchema = z.strictObject({
  question: z
    .string()
    .max(CHECKIN_LIMITS.text)
    .refine((question) => question.trim().length > 0, { message: "must not be blank" }),
  answer: z.string().max(CHECKIN_LIMITS.text),
});

/**
 * The submit input (CHK-002 AC1). Unknown keys are refused, so habit ticks cannot be sent with a
 * check-in (HAB-012 is retired). `day` is optional: without it the API works the day out (CHK-003).
 */
export const submitCheckinSchema = z.strictObject({
  externalId: z.string().trim().min(1).max(CHECKIN_LIMITS.externalId),
  answers: z.array(checkinAnswerSchema).min(1).max(CHECKIN_LIMITS.answers),
  day: z
    .string()
    .regex(DAY_SHAPE, { message: "must be a day as YYYY-MM-DD" })
    .refine(isRealDay, { message: "must be a real calendar day" })
    .optional(),
});

export type SubmitCheckinInput = z.input<typeof submitCheckinSchema>;
