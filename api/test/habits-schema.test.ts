import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import { habits, type NewHabit } from "../src/schema";

// Storage only: the habits table and its first migration (#116). Requirement IDs are named when
// the validation rules land in #117. Synthetic habits only (the repository is public). The local
// D1 is shared by the tests in this file, so every test uses names of its own.
function syntheticHabit(label: string): NewHabit {
  return {
    name: `Synthetic ${label} habit`,
    description: "A synthetic habit for a storage test.",
    kind: HabitKind.Counted,
    kindConfig: { target: 8, unit: "glasses" },
    schedule: HabitScheduleKind.Weekdays,
    scheduleConfig: { weekdays: [1, 3, 5] },
    xpEquation: [
      { stat: CharacterStat.Physique, weight: 1 },
      { stat: CharacterStat.Mind, weight: 3 },
    ],
  };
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

describe("habits schema and its first migration", () => {
  const db = createDb(env.DB);

  it("the habits table has the columns the schema declares", async () => {
    const cols = await columns("habits");
    expect(Object.keys(cols).sort()).toEqual(
      [
        "archived_at",
        "created_at",
        "description",
        "icon",
        "id",
        "kind",
        "kind_config",
        "name",
        "schedule",
        "schedule_config",
        "sort_position",
        "updated_at",
        "xp_equation",
      ].sort(),
    );
    expect(cols.id).toMatchObject({ type: "INTEGER", pk: 1 });
    expect(cols.name.notnull).toBe(1);
    expect(cols.icon.notnull).toBe(0);
    expect(cols.archived_at.notnull).toBe(0);
  });

  it("a habit round-trips with its kind and schedule configs and its XP equation unchanged", async () => {
    const [created] = await db.insert(habits).values(syntheticHabit("Roundtrip")).returning();

    const read = await db.query.habits.findFirst({ where: eq(habits.id, created.id) });

    expect(read).toMatchObject({
      name: "Synthetic Roundtrip habit",
      description: "A synthetic habit for a storage test.",
      kind: HabitKind.Counted,
      kindConfig: { target: 8, unit: "glasses" },
      schedule: HabitScheduleKind.Weekdays,
      scheduleConfig: { weekdays: [1, 3, 5] },
      xpEquation: [
        { stat: CharacterStat.Physique, weight: 1 },
        { stat: CharacterStat.Mind, weight: 3 },
      ],
      icon: null,
      archivedAt: null,
      sortPosition: 0,
    });
    expect(typeof created.id).toBe("number");
  });

  it("two active habits may share a name", async () => {
    const first = await db.insert(habits).values(syntheticHabit("Shared")).returning();
    const second = await db.insert(habits).values(syntheticHabit("Shared")).returning();
    expect(first[0].name).toBe(second[0].name);
    expect(first[0].id).not.toBe(second[0].id);
  });

  it("an update moves updated_at and keeps created_at", async () => {
    const [created] = await db.insert(habits).values(syntheticHabit("Update")).returning();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const [updated] = await db
      .update(habits)
      .set({ sortPosition: 2 })
      .where(eq(habits.id, created.id))
      .returning();

    expect(updated.sortPosition).toBe(2);
    expect(updated.createdAt.getTime()).toBe(created.createdAt.getTime());
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
  });

  it("an archived habit stays in the table with archived_at set", async () => {
    const [created] = await db.insert(habits).values(syntheticHabit("Archive")).returning();
    const archivedAt = new Date();
    await db.update(habits).set({ archivedAt }).where(eq(habits.id, created.id));

    const read = await db.query.habits.findFirst({ where: eq(habits.id, created.id) });
    expect(read?.archivedAt?.getTime()).toBe(archivedAt.getTime());
  });
});
