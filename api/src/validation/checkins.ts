import { z } from "zod";

/**
 * Input validation for the owner's check-in reads (CHK-006). A day is `YYYY-MM-DD` and must be a
 * real calendar day. A range is inclusive and at most `CHECKIN_RANGE_DAYS` days long (CHK-006
 * Default: 366, so a leap year fits within about one year).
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
