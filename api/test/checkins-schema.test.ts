import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { diary, type NewDiaryEntry } from "../src/schema";

// Storage only: the diary table and its first migration (#69). Requirement IDs are named when the
// routes land in #70. Synthetic questions and answers only (the repository is public). The local D1
// is shared by the tests in this file, so every test uses its own day and external id.

/** Drizzle wraps D1 errors in "Failed query: …"; the constraint message is on the cause. */
async function constraintError(query: PromiseLike<unknown>): Promise<string> {
  try {
    await query;
  } catch (error) {
    return String((error as Error).cause ?? error);
  }
  throw new Error("expected the query to be refused");
}

interface Column {
  name: string;
  type: string;
  notnull: number;
  pk: number;
}

async function columns(table: string): Promise<Record<string, Omit<Column, "name">>> {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all<Column>();
  return Object.fromEntries(results.map(({ name, type, notnull, pk }) => [name, { type, notnull, pk }]));
}

function syntheticEntry(label: string, day: string): NewDiaryEntry {
  return {
    externalId: `synthetic-${label}`,
    day,
    answers: [
      { question: "Synthetic question one?", answer: "A synthetic answer." },
      { question: "Synthetic question two?", answer: "Another synthetic answer." },
    ],
    submittedAt: new Date("2026-06-01T21:30:00Z"),
  };
}

describe("check-ins schema and its first migration", () => {
  const db = createDb(env.DB);

  it("the diary table has the columns the schema declares and no archived_at", async () => {
    const cols = await columns("diary");
    expect(Object.keys(cols).sort()).toEqual(
      ["answers", "created_at", "day", "external_id", "id", "submitted_at"].sort(),
    );
    expect(cols.id).toMatchObject({ type: "INTEGER", pk: 1 });
    expect(cols.external_id.notnull).toBe(1);
    expect(cols.day.notnull).toBe(1);
    expect(cols.answers.notnull).toBe(1);
  });

  it("a check-in round-trips with its question and answer strings unchanged", async () => {
    const entry = syntheticEntry("roundtrip", "2001-01-01");
    const [created] = await db.insert(diary).values(entry).returning();

    const read = await db.query.diary.findFirst({ where: eq(diary.id, created.id) });

    expect(read).toMatchObject({
      externalId: "synthetic-roundtrip",
      day: "2001-01-01",
      answers: entry.answers,
    });
    expect(read?.submittedAt.getTime()).toBe(entry.submittedAt.getTime());
    expect(typeof created.id).toBe("number");
  });

  it("a second check-in for the same day is refused", async () => {
    await db.insert(diary).values(syntheticEntry("first-day", "2001-01-02"));
    const message = await constraintError(
      db.insert(diary).values({ ...syntheticEntry("second-day", "2001-01-02") }),
    );
    expect(message).toMatch(/UNIQUE constraint failed: diary\.day/);
  });

  it("a second check-in with the same external id is refused", async () => {
    await db.insert(diary).values(syntheticEntry("same-id", "2001-01-03"));
    const message = await constraintError(
      db.insert(diary).values({ ...syntheticEntry("same-id", "2001-01-04") }),
    );
    expect(message).toMatch(/UNIQUE constraint failed: diary\.external_id/);
  });
});
