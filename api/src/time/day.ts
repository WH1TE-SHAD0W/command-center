/**
 * The owner's timezone (PLT-014 AC4). A constant, not configuration.
 */
export const OWNER_TIME_ZONE = "Europe/Dublin";

/**
 * The hour (local time) at which the owner's day starts (PLT-014 AC4). A constant, not configuration.
 */
export const DAY_CUTOFF_HOUR = 3;

const MS_PER_DAY = 86_400_000;

// Intl handles the daylight-saving changes; Workers support it, so no dependency is needed.
const localParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: OWNER_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * The owner's day (`YYYY-MM-DD`) that an instant belongs to (PLT-014 AC1, AC2). Before the 03:00
 * cutoff in Europe/Dublin the day is the previous calendar day: 01:30 on 2026-03-11 gives
 * 2026-03-10. Pure: the result depends only on the instant. Throws a RangeError for an invalid date.
 */
export function ownerDay(instant: Date | number): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) throw new RangeError("invalid instant");

  const parts = Object.fromEntries(localParts.formatToParts(date).map((p) => [p.type, p.value]));
  // The Dublin calendar date, held as a UTC midnight so that subtracting a day never meets DST.
  const calendarDay = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const beforeCutoff = Number(parts.hour) < DAY_CUTOFF_HOUR;

  return new Date(calendarDay - (beforeCutoff ? MS_PER_DAY : 0)).toISOString().slice(0, 10);
}
