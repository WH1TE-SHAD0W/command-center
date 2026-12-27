import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { IdeaStatus } from "../enums/idea-status";

/** Someone the owner met. Third-party personal data: never in logs, errors or fixtures (IDA-001). */
export interface PersonMet {
  name: string;
  note: string;
}

/**
 * The problems and ideas the owner notes at meetups (IDA-001). Nothing is deleted: an idea is
 * archived (ADR 0009). There is no category, tag, blueprint or meetup table.
 *
 * `status` is typed with its enum but has no CHECK in SQL: it is validated at the edge, so adding a
 * status needs no migration (ADR 0011 rule 5).
 */
export const ideas = sqliteTable("ideas_ideas", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /**
   * The client's id for the idea; a retried capture with the same id stores nothing (IDA-002). NULL
   * for ideas captured in the browser: SQLite's unique index lets any number of NULLs through.
   */
  externalId: text("external_id").unique(),
  title: text("title").notNull(),
  /** The raw text, as the owner noted it. Never logged. */
  note: text("note").notNull(),
  /** Free text: the meetup or event the idea came from. */
  source: text("source"),
  /** When the idea was noted; it also serves as the meetup date (IDA-001 AC5). */
  capturedAt: integer("captured_at", { mode: "timestamp_ms" }).notNull(),
  people: text("people", { mode: "json" }).$type<PersonMet[]>().notNull().default([]),
  status: text("status").$type<IdeaStatus>().notNull(),
  /** When the status last changed; NULL while the idea still has its first status. */
  statusChangedAt: integer("status_changed_at", { mode: "timestamp_ms" }),
  /** The idea's vector, made by the API itself (IDA-012). Empty until that exists. */
  embedding: text("embedding", { mode: "json" }).$type<number[]>(),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
});

export type Idea = typeof ideas.$inferSelect;
export type NewIdea = typeof ideas.$inferInsert;
