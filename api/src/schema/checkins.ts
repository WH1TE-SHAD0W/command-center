import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One question and its answer, as the owner gave them. Both are plain strings (CHK-001). */
export interface CheckinAnswer {
  question: string;
  answer: string;
}

/**
 * The nightly check-ins, one per day (CHK-001). The table is named `diary` as the spec says. It has
 * no `archived_at`: entries are updated in place and never deleted (ADR 0009). A check-in carries no
 * habit ticks; habits are logged through their own events (HAB-012 retired).
 */
export const diary = sqliteTable("diary", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** The client's id for the check-in; a retried push with the same id stores nothing (CHK-003). */
  externalId: text("external_id").notNull().unique(),
  /** The calendar day the check-in is for, as `YYYY-MM-DD`. One check-in per day. */
  day: text("day").notNull().unique(),
  answers: text("answers", { mode: "json" }).$type<CheckinAnswer[]>().notNull().default([]),
  submittedAt: integer("submitted_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type DiaryEntry = typeof diary.$inferSelect;
export type NewDiaryEntry = typeof diary.$inferInsert;
