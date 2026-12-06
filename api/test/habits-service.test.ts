import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import {
  archiveHabit,
  createHabit,
  getHabit,
  HabitNotFoundError,
  HabitValidationError,
  updateHabit,
} from "../src/services/habits";

// The habits service: create, update and archive (#117). Synthetic habits only (the repository is
// public). The local D1 is shared by the tests in this file, so every test builds its own habits.
const db = createDb(env.DB);

function syntheticHabit(label: string) {
  return {
    name: `Synthetic ${label} habit`,
    kind: HabitKind.Counted,
    kindConfig: { target: 8, unit: "glasses" },
    schedule: HabitScheduleKind.Weekdays,
    scheduleConfig: { days: [1, 3, 5] },
    xpEquation: [{ stat: CharacterStat.Physique }, { stat: CharacterStat.Mind, weight: 3 }],
  };
}

/** The field names a refused input reports; the message itself is not checked here. */
async function refusedFields(run: () => Promise<unknown>): Promise<string[]> {
  try {
    await run();
  } catch (error) {
    if (error instanceof HabitValidationError) return Object.keys(error.fields).sort();
    throw error;
  }
  throw new Error("expected the input to be refused");
}

describe("habits service: validation of a habit's fields (HAB-003, HAB-004)", () => {
  it("HAB-003 AC3: a stored habit reads back with its configs and XP equation unchanged", async () => {
    const created = await createHabit(db, syntheticHabit("Read back"));
    const read = await getHabit(db, created.id);
    expect(read.kindConfig).toEqual({ target: 8, unit: "glasses" });
    expect(read.scheduleConfig).toEqual({ days: [1, 3, 5] });
    expect(read.xpEquation).toEqual([
      { stat: CharacterStat.Physique, weight: 1 },
      { stat: CharacterStat.Mind, weight: 3 },
    ]);
  });

  it("HAB-003 AC1: a created habit is stored with its fields, the icon empty and the sort position 0", async () => {
    const created = await createHabit(db, syntheticHabit("Stored"));
    expect(created).toMatchObject({
      name: "Synthetic Stored habit",
      description: null,
      kind: HabitKind.Counted,
      kindConfig: { target: 8, unit: "glasses" },
      schedule: HabitScheduleKind.Weekdays,
      scheduleConfig: { days: [1, 3, 5] },
      icon: null,
      sortPosition: 0,
      archivedAt: null,
    });
  });

  it("HAB-003 AC2: two active habits may share a name", async () => {
    const first = await createHabit(db, syntheticHabit("Twin"));
    const second = await createHabit(db, syntheticHabit("Twin"));
    expect(first.name).toBe(second.name);
    expect(first.id).not.toBe(second.id);
  });

  it("HAB-003 AC3: a name of exactly 80 characters is stored and one of 81 is refused", async () => {
    const exact = "n".repeat(80);
    const created = await createHabit(db, { ...syntheticHabit("Limit"), name: exact });
    expect(created.name).toBe(exact);
    expect(await refusedFields(() => createHabit(db, { ...syntheticHabit("Limit"), name: "n".repeat(81) }))).toEqual(
      ["name"],
    );
  });

  it("HAB-003 AC3: an empty name is refused as a field error", async () => {
    expect(await refusedFields(() => createHabit(db, { ...syntheticHabit("Empty"), name: "   " }))).toEqual([
      "name",
    ]);
  });

  it("HAB-003 AC3: a description of exactly 500 characters is stored and one of 501 is refused", async () => {
    const exact = "d".repeat(500);
    const created = await createHabit(db, { ...syntheticHabit("Long"), description: exact });
    expect(created.description).toBe(exact);
    expect(
      await refusedFields(() => createHabit(db, { ...syntheticHabit("Long"), description: "d".repeat(501) })),
    ).toEqual(["description"]);
  });

  it("HAB-003 AC4: an icon sent with the input is not stored; the icon stays null", async () => {
    const created = await createHabit(db, { ...syntheticHabit("Icon"), icon: "star" });
    expect(created.icon).toBeNull();
    const updated = await updateHabit(db, created.id, { icon: "star", name: "Synthetic Icon habit renamed" });
    expect(updated.icon).toBeNull();
  });

  it("HAB-004 AC1: a stat outside the shared enum is refused as a field error", async () => {
    expect(
      await refusedFields(() =>
        createHabit(db, { ...syntheticHabit("Stat"), xpEquation: [{ stat: "luck", weight: 1 }] }),
      ),
    ).toEqual(["xpEquation.0.stat"]);
  });

  it("HAB-004 AC2: a stat given twice is refused, and a weight not given defaults to 1", async () => {
    expect(
      await refusedFields(() =>
        createHabit(db, {
          ...syntheticHabit("Repeat"),
          xpEquation: [{ stat: CharacterStat.Mind }, { stat: CharacterStat.Mind, weight: 2 }],
        }),
      ),
    ).toEqual(["xpEquation"]);

    const created = await createHabit(db, syntheticHabit("Default"));
    expect(created.xpEquation).toEqual([
      { stat: CharacterStat.Physique, weight: 1 },
      { stat: CharacterStat.Mind, weight: 3 },
    ]);
  });

  it("HAB-004 AC3: an empty equation is refused", async () => {
    expect(await refusedFields(() => createHabit(db, { ...syntheticHabit("Empty eq"), xpEquation: [] }))).toEqual([
      "xpEquation",
    ]);
  });

  it("HAB-004 AC3: a weight of 0 or of 101 is refused, and 100 is accepted", async () => {
    expect(
      await refusedFields(() =>
        createHabit(db, { ...syntheticHabit("Zero"), xpEquation: [{ stat: CharacterStat.Craft, weight: 0 }] }),
      ),
    ).toEqual(["xpEquation.0.weight"]);
    expect(
      await refusedFields(() =>
        createHabit(db, { ...syntheticHabit("Over"), xpEquation: [{ stat: CharacterStat.Craft, weight: 101 }] }),
      ),
    ).toEqual(["xpEquation.0.weight"]);
    const top = await createHabit(db, {
      ...syntheticHabit("Top"),
      xpEquation: [{ stat: CharacterStat.Craft, weight: 100 }],
    });
    expect(top.xpEquation).toEqual([{ stat: CharacterStat.Craft, weight: 100 }]);
  });

  it("a counted kind refuses a target of 0 or of 1001, and the refusal names the config", async () => {
    expect(
      await refusedFields(() =>
        createHabit(db, { ...syntheticHabit("Target"), kindConfig: { target: 0, unit: "x" } }),
      ),
    ).toEqual(["kindConfig"]);
    expect(
      await refusedFields(() =>
        createHabit(db, { ...syntheticHabit("Target"), kindConfig: { target: 1001, unit: "x" } }),
      ),
    ).toEqual(["kindConfig"]);
  });

  it("an unknown kind or schedule is refused as a field error", async () => {
    expect(await refusedFields(() => createHabit(db, { ...syntheticHabit("Kind"), kind: "sometimes" }))).toEqual([
      "kind",
    ]);
    expect(
      await refusedFields(() => createHabit(db, { ...syntheticHabit("Sched"), schedule: "whenever" })),
    ).toEqual(["schedule"]);
  });
});

describe("habits service: create, update and archive", () => {
  it("creating a habit validates every field and stores it", async () => {
    const created = await createHabit(db, syntheticHabit("Create"));
    const read = await getHabit(db, created.id);
    expect(read.name).toBe("Synthetic Create habit");
  });

  it("an update changes only the fields given and moves updated_at", async () => {
    const created = await createHabit(db, { ...syntheticHabit("Update"), description: "before" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await updateHabit(db, created.id, { sortPosition: 4 });

    expect(updated.sortPosition).toBe(4);
    expect(updated.name).toBe(created.name);
    expect(updated.description).toBe("before");
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
  });

  it("changing the kind without a config that fits it is refused, and nothing changes", async () => {
    const created = await createHabit(db, syntheticHabit("Kind change"));
    expect(await refusedFields(() => updateHabit(db, created.id, { kind: HabitKind.YesNo }))).toEqual([
      "kindConfig",
    ]);
    const still = await getHabit(db, created.id);
    expect(still.kind).toBe(HabitKind.Counted);
  });

  it("an update with a field that does not validate is refused and stores nothing", async () => {
    const created = await createHabit(db, syntheticHabit("Refuse update"));
    expect(await refusedFields(() => updateHabit(db, created.id, { name: "" }))).toEqual(["name"]);
    expect((await getHabit(db, created.id)).name).toBe("Synthetic Refuse update habit");
  });

  it("an unknown id is refused as not found, for update and archive", async () => {
    await expect(updateHabit(db, 999_999_001, { name: "Nobody" })).rejects.toBeInstanceOf(HabitNotFoundError);
    await expect(archiveHabit(db, 999_999_001)).rejects.toBeInstanceOf(HabitNotFoundError);
  });

  it("archiving sets archived_at, and archiving twice keeps the first timestamp", async () => {
    const created = await createHabit(db, syntheticHabit("Archive"));
    const first = await archiveHabit(db, created.id);
    expect(first.archivedAt).toBeInstanceOf(Date);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const again = await archiveHabit(db, created.id);
    expect(again.archivedAt?.getTime()).toBe(first.archivedAt?.getTime());
  });

  it("an archived habit is still returned by id, marked archived, and is not deleted", async () => {
    const created = await createHabit(db, syntheticHabit("Stays"));
    await archiveHabit(db, created.id);
    const read = await getHabit(db, created.id);
    expect(read.archivedAt).toBeInstanceOf(Date);
  });
});
