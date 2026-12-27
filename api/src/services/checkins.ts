import { and, desc, eq, gte, lte } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db";
import type { AppEvents } from "../events";
import { diary, type CheckinAnswer, type DiaryEntry } from "../schema/checkins";
import { ownerDay } from "../time/day";
import {
  checkinRangeSchema,
  daySchema,
  submitCheckinSchema,
  updateCheckinSchema,
  type CheckinRange,
} from "../validation/checkins";

/** The check-ins' logic, and the only place that queries the diary table (ADR 0011). */

/** Invalid input, as messages per field path (`answers.0.question`). The input is never echoed. */
export class CheckinValidationError extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super("invalid check-in input");
    this.name = "CheckinValidationError";
  }
}

/** A check-in for this day already exists (CHK-002 AC2). It names the existing one. */
export class CheckinDuplicateError extends Error {
  constructor(
    readonly checkinId: number,
    readonly day: string,
  ) {
    super("a check-in for this day already exists");
    this.name = "CheckinDuplicateError";
  }
}

/** No check-in exists for the day (CHK-006 AC2) or with the id (CHK-005 AC5). */
export class CheckinNotFoundError extends Error {
  constructor() {
    super("check-in not found");
    this.name = "CheckinNotFoundError";
  }
}

/**
 * What a submit and an update return (CHK-005 AC2): the id, the day and whether this was a retry of
 * an earlier submission. Never the answers.
 */
export interface CheckinAcknowledgement {
  id: number;
  day: string;
  duplicate: boolean;
}

type Fields = Record<string, string[]>;

function fieldsOf(error: { issues: { path: PropertyKey[]; message: string }[] }): Fields {
  const fields: Fields = {};
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.map(String).join(".") : "input";
    (fields[field] ??= []).push(issue.message);
  }
  return fields;
}

/** Checks the shape with zod and returns the parsed value, or throws the field errors. */
function parseShape<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new CheckinValidationError(fieldsOf(parsed.error));
  return parsed.data;
}

function acknowledge(row: Pick<DiaryEntry, "id" | "day">, duplicate: boolean): CheckinAcknowledgement {
  return { id: row.id, day: row.day, duplicate };
}

async function findByExternalId(db: Db, externalId: string) {
  return db.query.diary.findFirst({ where: eq(diary.externalId, externalId) });
}

async function findByDay(db: Db, day: string) {
  return db.query.diary.findFirst({ where: eq(diary.day, day) });
}

/** The unique keys refused the insert: a retry or a second submit for the day raced this one. */
function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: unknown } | null)?.cause ?? error;
  return /UNIQUE constraint failed/.test(String(cause));
}

/**
 * Submits the owner's check-in for a day (CHK-002, CHK-003). Without `day` the day comes from the
 * submission time through the 03:00 boundary (PLT-014); with `day` the check-in is a backfill, and a
 * day after the owner's current day is refused. A retry with the same external id stores nothing
 * and returns the original acknowledgement with `duplicate: true` (CHK-002 AC3). A second check-in
 * for a day that already has one is refused with that check-in's id and day (CHK-002 AC2).
 *
 * After a new check-in is stored, `checkin.submitted` is emitted with the id, the day and the
 * submission time, never the answers (CHK-004). A retry emits nothing. A failing listener never
 * fails the submission: the bus isolates it and the check-in is already stored.
 */
export async function submitCheckin(
  db: Db,
  events: AppEvents,
  input: unknown,
  now: Date = new Date(),
): Promise<CheckinAcknowledgement> {
  const data = parseShape(submitCheckinSchema, input);
  const today = ownerDay(now);
  if (data.day !== undefined && data.day > today) {
    throw new CheckinValidationError({ day: ["a check-in cannot be for a future day"] });
  }
  const day = data.day ?? today;

  const retry = await findByExternalId(db, data.externalId);
  if (retry) return acknowledge(retry, true);

  const sameDay = await findByDay(db, day);
  if (sameDay) throw new CheckinDuplicateError(sameDay.id, sameDay.day);

  let row: DiaryEntry;
  try {
    [row] = await db
      .insert(diary)
      .values({ externalId: data.externalId, day, answers: data.answers, submittedAt: now })
      .returning();
  } catch (error) {
    // Only the unique keys are reported. Any other failure is replaced by a generic error, because
    // the driver's message carries the SQL and its parameters, which are the answers.
    if (!isUniqueViolation(error)) throw new Error("check-in could not be stored");
    const raced = await findByExternalId(db, data.externalId);
    if (raced) return acknowledge(raced, true);
    const other = await findByDay(db, day);
    if (other) throw new CheckinDuplicateError(other.id, other.day);
    throw new Error("check-in could not be stored");
  }

  try {
    await events.emit("checkin.submitted", {
      checkin_id: row.id,
      day: row.day,
      submitted_at: row.submittedAt.toISOString(),
    });
  } catch (error) {
    // The bus refuses only a payload that breaks its catalog, which is a bug here. The check-in
    // is already stored, so the submission still succeeds. Only the error's name is kept.
    console.error(`checkin.event_refused error=${error instanceof Error ? error.name : "NonError"}`);
  }

  return acknowledge(row, false);
}

/**
 * Replaces the whole answer list of an existing check-in, found by its id (CHK-005). Its day,
 * external id and `submitted_at` stay as they were, and `checkin.submitted` is not emitted: it
 * announces a new check-in, not a correction (CHK-004 AC4), so this takes no bus.
 */
export async function updateCheckin(db: Db, input: unknown): Promise<CheckinAcknowledgement> {
  const { id, answers } = parseShape(updateCheckinSchema, input);
  let row: Pick<DiaryEntry, "id" | "day"> | undefined;
  try {
    [row] = await db
      .update(diary)
      .set({ answers })
      .where(eq(diary.id, id))
      .returning({ id: diary.id, day: diary.day });
  } catch {
    // As in the submit: the driver's message carries the parameters, which are the answers.
    throw new Error("check-in could not be stored");
  }
  if (!row) throw new CheckinNotFoundError();
  return acknowledge(row, false);
}

/** The owner's read view of a check-in (CHK-006). The external id and timestamps stay private. */
export interface CheckinView {
  id: number;
  day: string;
  answers: CheckinAnswer[];
  submittedAt: string;
}

const view = (row: DiaryEntry): CheckinView => ({
  id: row.id,
  day: row.day,
  answers: row.answers,
  submittedAt: row.submittedAt.toISOString(),
});

/** Parses the range, or throws `CheckinValidationError` (CHK-006 AC2). */
export function parseCheckinRange(input: unknown): CheckinRange {
  return parseShape(checkinRangeSchema, input);
}

/** The check-ins from `from` to `to`, both included, newest first (CHK-006 AC1). */
export async function listCheckins(db: Db, input: unknown): Promise<CheckinView[]> {
  const range = parseCheckinRange(input);
  const rows = await db
    .select()
    .from(diary)
    .where(and(gte(diary.day, range.from), lte(diary.day, range.to)))
    .orderBy(desc(diary.day));
  return rows.map(view);
}

/** One check-in by its day, or `CheckinNotFoundError` (CHK-006 AC1, AC2). */
export async function getCheckinByDay(db: Db, day: string): Promise<CheckinView> {
  const parsed = daySchema.safeParse(day);
  if (!parsed.success) throw new CheckinValidationError(fieldsOf(parsed.error));
  const [row] = await db.select().from(diary).where(eq(diary.day, day)).limit(1);
  if (!row) throw new CheckinNotFoundError();
  return view(row);
}
