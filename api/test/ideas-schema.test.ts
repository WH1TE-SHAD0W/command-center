import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { IdeaStatus, ideaStatusSchema } from "../src/enums/idea-status";
import { ideas, type NewIdea } from "../src/schema";

// Storage only: the ideas table and its first migration (#78). Synthetic ideas and people only (the
// repository is public). The local D1 is shared by the tests in this file, so every test uses its
// own external id.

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

function syntheticIdea(label: string): NewIdea {
  return {
    externalId: `synthetic-${label}`,
    title: `Synthetic ${label} idea`,
    note: "A synthetic note.\nWith a second line, \"quotes\" and ľščťž.",
    source: "Synthetic Meetup",
    capturedAt: new Date("2001-02-03T19:30:00.123Z"),
    people: [
      { name: "Synthetic Person One", note: "Talked about a synthetic topic." },
      { name: "Synthetic Person Two", note: "" },
    ],
    status: IdeaStatus.New,
  };
}

describe("#78 ideas schema and its first migration", () => {
  const db = createDb(env.DB);

  it("IDA-001 AC1: the ideas_ideas table has exactly the columns the spec lists", async () => {
    const cols = await columns("ideas_ideas");
    expect(Object.keys(cols).sort()).toEqual([
      "archived_at",
      "captured_at",
      "created_at",
      "embedding",
      "external_id",
      "id",
      "note",
      "people",
      "source",
      "status",
      "status_changed_at",
      "title",
      "updated_at",
    ]);
    expect(cols.id).toMatchObject({ type: "INTEGER", pk: 1 });

    const required = Object.keys(cols).filter((name) => cols[name].notnull === 1);
    expect(required.sort()).toEqual([
      "captured_at",
      "created_at",
      "id",
      "note",
      "people",
      "status",
      "title",
      "updated_at",
    ]);
  });

  it("IDA-001 AC1: ids are auto-incrementing integers", async () => {
    const [first] = await db.insert(ideas).values(syntheticIdea("first-id")).returning();
    const [second] = await db.insert(ideas).values(syntheticIdea("second-id")).returning();
    expect(Number.isInteger(first.id)).toBe(true);
    expect(second.id).toBeGreaterThan(first.id);
  });

  it("IDA-001 AC1: a second idea with the same external id is refused", async () => {
    await db.insert(ideas).values(syntheticIdea("same-id"));
    const message = await constraintError(db.insert(ideas).values(syntheticIdea("same-id")));
    expect(message).toMatch(/UNIQUE constraint failed: ideas_ideas\.external_id/);
  });

  it("IDA-001 AC1: ideas without an external id are all stored", async () => {
    const browserIdea = { ...syntheticIdea("browser"), externalId: undefined };
    const [first] = await db.insert(ideas).values(browserIdea).returning();
    const [second] = await db.insert(ideas).values(browserIdea).returning();
    expect(first.externalId).toBeNull();
    expect(second.externalId).toBeNull();
    expect(second.id).not.toBe(first.id);
  });

  it("IDA-001 AC1: the statuses are exactly new, exploring, done and dropped", () => {
    expect(Object.values(IdeaStatus)).toEqual(["new", "exploring", "done", "dropped"]);
    for (const status of Object.values(IdeaStatus)) {
      expect(ideaStatusSchema.parse(status)).toBe(status);
    }
    expect(ideaStatusSchema.safeParse("triaged").success).toBe(false);
  });

  it("IDA-001 AC2: there is no category, tag, blueprint or meetup, as a column or as a table", async () => {
    const excluded = /categor|tag|blueprint|meetup/;
    expect(Object.keys(await columns("ideas_ideas")).filter((name) => excluded.test(name))).toEqual([]);

    const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{
      name: string;
    }>();
    const tables = results.map((r) => r.name);
    expect(tables).toContain("ideas_ideas");
    expect(tables.filter((name) => excluded.test(name))).toEqual([]);
  });

  it("IDA-001 AC3: an archived idea stays in the table with archived_at set", async () => {
    const [created] = await db.insert(ideas).values(syntheticIdea("archive")).returning();
    expect(created.archivedAt).toBeNull();
    const archivedAt = new Date("2001-03-01T10:00:00Z");
    await db.update(ideas).set({ archivedAt }).where(eq(ideas.id, created.id));

    const read = await db.query.ideas.findFirst({ where: eq(ideas.id, created.id) });
    expect(read).toMatchObject({ title: created.title, note: created.note, archivedAt });
  });

  it("IDA-001 AC4: a synthetic idea round-trips through D1 unchanged, with an empty embedding", async () => {
    const idea = syntheticIdea("roundtrip");
    const [created] = await db.insert(ideas).values(idea).returning();

    const read = await db.query.ideas.findFirst({ where: eq(ideas.id, created.id) });

    expect(read).toEqual({
      ...idea,
      id: created.id,
      statusChangedAt: null,
      embedding: null,
      archivedAt: null,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    });
    expect(created.createdAt).toBeInstanceOf(Date);
  });

  it("IDA-001 AC4: an idea without a source or people is stored with none", async () => {
    const { source: _source, people: _people, ...minimal } = syntheticIdea("minimal");
    const [created] = await db.insert(ideas).values(minimal).returning();
    expect(created.source).toBeNull();
    expect(created.people).toEqual([]);
  });

  it("IDA-001 AC5: captured_at keeps a past meetup date apart from created_at, with no other date field", async () => {
    const [created] = await db.insert(ideas).values(syntheticIdea("meetup-date")).returning();
    expect(created.capturedAt.toISOString()).toBe("2001-02-03T19:30:00.123Z");
    expect(created.createdAt.getTime()).toBeGreaterThan(created.capturedAt.getTime());

    const names = Object.keys(await columns("ideas_ideas"));
    expect(names.filter((name) => /date$|day/.test(name))).toEqual([]);
  });

  it("IDA-001 AC1: an update moves updated_at and keeps created_at", async () => {
    const [created] = await db.insert(ideas).values(syntheticIdea("update")).returning();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const [updated] = await db
      .update(ideas)
      .set({ title: "Synthetic corrected idea" })
      .where(eq(ideas.id, created.id))
      .returning();
    expect(updated.createdAt.getTime()).toBe(created.createdAt.getTime());
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
  });
});
