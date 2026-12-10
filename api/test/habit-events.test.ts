import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import { ownerDay } from "../src/time/day";
import { diary, events, habits } from "../src/schema";
import {
  archiveHabit,
  createHabit,
  HabitArchivedError,
  HabitNotFoundError,
  HabitValidationError,
  logHabitEvent,
  updateHabit,
} from "../src/services/habits";

// Ticks and untricks as append-only events, with the owner's day (#118). Synthetic habits only (the
// repository is public). The local D1 is shared by the tests in this file, so every test builds its
// own habit and uses days of its own. No requirement ID is named here: the habit events requirement
// stays accepted until every one of its criteria is covered.
const db = createDb(env.DB);

const DAY_MS = 86_400_000;

function syntheticHabit(label: string) {
  return {
    name: `Synthetic ${label} habit`,
    kind: HabitKind.Counted,
    kindConfig: { target: 8, unit: "glasses" },
    schedule: HabitScheduleKind.EveryDay,
    scheduleConfig: {},
    xpEquation: [{ stat: CharacterStat.Physique, weight: 2 }, { stat: CharacterStat.Mind }],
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

async function storedEventsOf(habitId: number) {
  return db.select().from(events).where(eq(events.habitId, habitId)).orderBy(events.id);
}

describe("habit events: ticks, untricks and the owner's day", () => {
  it("HAB-008 AC1: a tick at 01:30 on 2026-03-11 belongs to the owner's day 2026-03-10", async () => {
    const habit = await createHabit(db, syntheticHabit("Early tick"));
    const event = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-11T01:30:00Z" });
    expect(ownerDay(event.occurredAt)).toBe("2026-03-10");
    expect(event.occurredAt.toISOString()).toBe("2026-03-11T01:30:00.000Z");
  });

  it("HAB-008 AC1: a tick with no time is stamped now and belongs to the owner's day of now", async () => {
    const habit = await createHabit(db, syntheticHabit("Now tick"));
    const event = await logHabitEvent(db, habit.id, { value: 1 });
    expect(Math.abs(event.occurredAt.getTime() - Date.now())).toBeLessThan(60_000);
    expect(ownerDay(event.occurredAt)).toBe(ownerDay(new Date()));
  });

  it("HAB-008 AC2: a tick after that day's check-in but before 03:00 still goes to that day", async () => {
    // A check-in for 2026-02-02 is submitted late that night; the next morning's tick is before 03:00.
    await db.insert(diary).values({
      externalId: "synthetic-checkin-day-cutoff",
      day: "2026-02-02",
      answers: [{ question: "Synthetic question", answer: "Synthetic answer" }],
      submittedAt: new Date("2026-02-02T23:30:00Z"),
    });
    const habit = await createHabit(db, syntheticHabit("After check-in"));
    const event = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-02-03T01:45:00Z" });
    expect(ownerDay(event.occurredAt)).toBe("2026-02-02");
  });

  it("an untick is a new event with a negative value, and the earlier tick stays", async () => {
    const habit = await createHabit(db, syntheticHabit("Untick"));
    const tick = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-01-10T12:00:00Z" });
    const untick = await logHabitEvent(db, habit.id, { value: -1, occurredAt: "2026-01-10T12:05:00Z" });

    expect(tick.value).toBe(1);
    expect(untick.value).toBe(-1);
    expect(untick.amounts).toEqual([
      { stat: CharacterStat.Physique, amount: -2 },
      { stat: CharacterStat.Mind, amount: -1 },
    ]);
    const rows = await storedEventsOf(habit.id);
    expect(rows.map((row) => row.id)).toEqual([tick.id, untick.id]);
    expect(rows[0].value).toBe(1);
  });

  it("an event row holds exactly its id, habit, time, value, amounts snapshot and created_at", async () => {
    const { results } = await env.DB.prepare("PRAGMA table_info(events)").all<{ name: string }>();
    expect(results.map((column) => column.name).sort()).toEqual(
      ["amounts", "created_at", "habit_id", "id", "occurred_at", "value"].sort(),
    );
  });

  it("a later edit of the habit's XP equation never changes an old event's amounts", async () => {
    const habit = await createHabit(db, syntheticHabit("Snapshot"));
    const before = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-01-11T09:00:00Z" });
    await updateHabit(db, habit.id, {
      xpEquation: [{ stat: CharacterStat.Craft, weight: 9 }],
    });
    const after = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-01-11T09:10:00Z" });

    const [stored] = await db.select().from(events).where(eq(events.id, before.id));
    expect(stored.amounts).toEqual([
      { stat: CharacterStat.Physique, amount: 2 },
      { stat: CharacterStat.Mind, amount: 1 },
    ]);
    expect(after.amounts).toEqual([{ stat: CharacterStat.Craft, amount: 9 }]);
  });

  it("a future day is refused, and nothing is stored for it", async () => {
    const habit = await createHabit(db, syntheticHabit("Future"));
    const twoDaysAhead = new Date(Date.now() + 2 * DAY_MS).toISOString();
    expect(await refusedFields(() => logHabitEvent(db, habit.id, { value: 1, occurredAt: twoDaysAhead }))).toEqual([
      "occurredAt",
    ]);
    expect(await storedEventsOf(habit.id)).toEqual([]);
  });

  it("a value other than +1 or -1 is refused, and so is a note or any other extra key", async () => {
    const habit = await createHabit(db, syntheticHabit("Values"));
    await expect(logHabitEvent(db, habit.id, { value: 0 })).rejects.toBeInstanceOf(HabitValidationError);
    await expect(logHabitEvent(db, habit.id, { value: 2 })).rejects.toBeInstanceOf(HabitValidationError);
    await expect(logHabitEvent(db, habit.id, { value: 1, note: "Synthetic note" })).rejects.toBeInstanceOf(
      HabitValidationError,
    );
    expect(await storedEventsOf(habit.id)).toEqual([]);
  });

  it("an unknown habit is refused as not found", async () => {
    await expect(logHabitEvent(db, 987_654, { value: 1 })).rejects.toBeInstanceOf(HabitNotFoundError);
  });

  it("an archived habit cannot be ticked, and its earlier events stay stored", async () => {
    const habit = await createHabit(db, syntheticHabit("Archived"));
    const earlier = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-01-12T10:00:00Z" });
    await archiveHabit(db, habit.id);

    await expect(logHabitEvent(db, habit.id, { value: 1 })).rejects.toBeInstanceOf(HabitArchivedError);
    const rows = await storedEventsOf(habit.id);
    expect(rows.map((row) => row.id)).toEqual([earlier.id]);
  });

  it("the habit row itself is never deleted by logging events", async () => {
    const habit = await createHabit(db, syntheticHabit("Kept"));
    await logHabitEvent(db, habit.id, { value: 1 });
    const [row] = await db.select().from(habits).where(eq(habits.id, habit.id));
    expect(row.id).toBe(habit.id);
  });
});
