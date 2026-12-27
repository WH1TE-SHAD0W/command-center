import { ownerDay, OWNER_TIME_ZONE } from "../../../api/src/time/day";
import { BINDING_BASE_URL, forwardedHeaders, type ApiFailure } from "./api";

/**
 * The Evening Log page's data: the owner's nightly check-ins, read over the binding (CHK-006). The
 * answers are the most sensitive data in the app: never log them or put them in an error.
 */

/** One check-in, as `GET /api/checkins` lists it. Questions and answers are plain text. */
export interface Checkin {
  id: number;
  /** The owner's day it belongs to, `YYYY-MM-DD`. */
  day: string;
  answers: { question: string; answer: string }[];
  /** When Hermes submitted it, as an ISO instant. */
  submittedAt: string;
}

export type CheckinList = { ok: true; checkins: Checkin[] } | ({ ok: false } & ApiFailure);
export type LatestCheckin = { ok: true; checkin: Checkin | null } | ({ ok: false } & ApiFailure);

/** The nights before today that the page looks at first. */
export const RECENT_NIGHTS = 30;
/** The longest range the API reads, both ends included (the CHK-006 default). */
export const MAX_RANGE_DAYS = 366;

const MS_PER_DAY = 86_400_000;

/** The day `days` before `day`, both `YYYY-MM-DD`. */
export function daysBefore(day: string, days: number): string {
  return new Date(Date.parse(day) - days * MS_PER_DAY).toISOString().slice(0, 10);
}

const isText = (value: unknown): value is string => typeof value === "string";

function isCheckin(value: unknown): value is Checkin {
  const checkin = value as Checkin | null;
  return (
    isText(checkin?.day) &&
    isText(checkin.submittedAt) &&
    !Number.isNaN(Date.parse(checkin.submittedAt)) &&
    Array.isArray(checkin.answers) &&
    checkin.answers.every((entry) => isText(entry?.question) && isText(entry?.answer))
  );
}

/**
 * The check-ins from `from` to `to`, both included, newest first. Never throws: failures come back
 * as `ok: false`. A malformed body is unreachable, so it shows as an error card, not as an empty day.
 */
export async function listCheckins(
  api: Fetcher,
  request: Request,
  from: string,
  to: string,
): Promise<CheckinList> {
  const url = new URL("/api/checkins", BINDING_BASE_URL);
  url.search = new URLSearchParams({ from, to }).toString();
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    const body = (await res.json()) as { checkins?: unknown } | null;
    if (!Array.isArray(body?.checkins) || !body.checkins.every(isCheckin)) {
      return { ok: false, reason: "unreachable" };
    }
    return { ok: true, checkins: body.checkins };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/**
 * The newest check-in up to `today`, or null without one in the longest range the API reads. The
 * recent nights are read first, so a year of answers is fetched only after a long gap.
 */
export async function getLatestCheckin(
  api: Fetcher,
  request: Request,
  today: string,
): Promise<LatestCheckin> {
  const recent = await listCheckins(api, request, daysBefore(today, RECENT_NIGHTS), today);
  if (!recent.ok) return recent;
  if (recent.checkins.length > 0) return { ok: true, checkin: recent.checkins[0] };
  const older = await listCheckins(
    api,
    request,
    daysBefore(today, MAX_RANGE_DAYS - 1),
    daysBefore(today, RECENT_NIGHTS + 1),
  );
  return older.ok ? { ok: true, checkin: older.checkins[0] ?? null } : older;
}

/** Which night a check-in's day is, seen from the owner's current day; the theme words it. */
export type Night = "tonight" | "last" | "earlier";

export function nightOf(day: string, today: string): Night {
  if (day >= today) return "tonight";
  return day === daysBefore(today, 1) ? "last" : "earlier";
}

const localTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: OWNER_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: OWNER_TIME_ZONE, dateStyle: "short" });

/**
 * The submission time on the owner's clock (`HH:MM`), with the date in front (`YYYY-MM-DD HH:MM`)
 * for a backfill sent after its own day was over (CHK-003 AC2).
 */
export function submittedLabel(checkin: Checkin): string {
  const instant = new Date(checkin.submittedAt);
  const time = localTime.format(instant);
  return ownerDay(instant) === checkin.day ? time : `${localDate.format(instant)} ${time}`;
}
