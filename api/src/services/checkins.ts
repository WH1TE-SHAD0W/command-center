import { and, desc, eq, gte, lte } from "drizzle-orm";
import type { Db } from "../db";
import { diary, type CheckinAnswer, type DiaryEntry } from "../schema/checkins";
import { checkinRangeSchema, daySchema, type CheckinRange } from "../validation/checkins";

/** The owner's read view of a check-in (CHK-006). The external id and timestamps stay private. */
export interface CheckinView {
  id: number;
  day: string;
  answers: CheckinAnswer[];
  submittedAt: string;
}

/** Invalid input; `fields` maps each field to its messages, and never echoes the values. */
export class CheckinValidationError extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super("invalid check-in input");
  }
}

/** No check-in exists for the day (CHK-006 AC2). */
export class CheckinNotFoundError extends Error {
  constructor() {
    super("check-in not found");
  }
}

function fieldsOf(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = String(issue.path[0] ?? "input");
    (fields[path] ??= []).push(issue.message);
  }
  return fields;
}

const view = (row: DiaryEntry): CheckinView => ({
  id: row.id,
  day: row.day,
  answers: row.answers,
  submittedAt: row.submittedAt.toISOString(),
});

/** Parses the range, or throws `CheckinValidationError` (CHK-006 AC2). */
export function parseCheckinRange(input: unknown): CheckinRange {
  const parsed = checkinRangeSchema.safeParse(input);
  if (!parsed.success) throw new CheckinValidationError(fieldsOf(parsed.error));
  return parsed.data;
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
