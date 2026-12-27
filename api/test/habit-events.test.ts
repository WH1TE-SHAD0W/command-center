import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import { logHabitEventSchema } from "../src/validation/habits";

// Ticks and untricks as append-only events, with the owner's day (#118). Synthetic habits only (the
// repository is public). The local D1 is shared by the tests in this file, so every test builds its
// own habit and uses days of its own.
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
  afterEach(() => void vi.useRealTimers());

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

  it("HAB-007 AC1, AC3: an untick is a new event with a negative value, and the earlier tick stays", async () => {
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

  it("HAB-007 AC2, AC7: an event row holds exactly its id, habit, external id, time, value, amounts and created_at", async () => {
    const { results } = await env.DB.prepare("PRAGMA table_info(events)").all<{ name: string }>();
    expect(results.map((column) => column.name).sort()).toEqual(
      ["amounts", "created_at", "external_id", "habit_id", "id", "occurred_at", "value"].sort(),
    );
  });

  it("HAB-007 AC2: a later edit of the habit's XP equation never changes an old event's amounts", async () => {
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

  it("HAB-007 AC5: a future day is refused, and nothing is stored for it", async () => {
    const habit = await createHabit(db, syntheticHabit("Future"));
    const twoDaysAhead = new Date(Date.now() + 2 * DAY_MS).toISOString();
    expect(await refusedFields(() => logHabitEvent(db, habit.id, { value: 1, occurredAt: twoDaysAhead }))).toEqual([
      "occurredAt",
    ]);
    expect(await storedEventsOf(habit.id)).toEqual([]);
  });

  // 03:00 in Dublin is 03:00 UTC in winter, so the owner's day 2026-03-10 ends at 2026-03-11T03:00Z.
  const NOW = new Date("2026-03-10T20:00:00Z");
  const LAST_OF_TODAY = "2026-03-11T02:59:59Z";
  const FIRST_OF_TOMORROW = "2026-03-11T03:00:00Z";

  it("HAB-007 AC5: the schema takes a later time today and refuses the first moment of tomorrow", () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    expect(logHabitEventSchema.safeParse({ value: 1, occurredAt: LAST_OF_TODAY }).success).toBe(true);
    const refused = logHabitEventSchema.safeParse({ value: 1, occurredAt: FIRST_OF_TOMORROW });
    expect(refused.error?.issues.map((issue) => issue.path)).toEqual([["occurredAt"]]);
  });

  it("HAB-007 AC5: the server refuses the first moment of tomorrow again, when the schema let it pass", async () => {
    const habit = await createHabit(db, syntheticHabit("Future boundary"));
    // Both times are long past on the real clock, so only the service's own check, on `now`, can refuse.
    const kept = await logHabitEvent(db, habit.id, { value: 1, occurredAt: LAST_OF_TODAY }, NOW);
    expect(
      await refusedFields(() => logHabitEvent(db, habit.id, { value: 1, occurredAt: FIRST_OF_TOMORROW }, NOW)),
    ).toEqual(["occurredAt"]);
    expect(await storedEventsOf(habit.id)).toEqual([kept]);
  });

  it("HAB-007 AC3, AC7: a value other than +1 or -1 is refused, and so is a note or any other extra key", async () => {
    const habit = await createHabit(db, syntheticHabit("Values"));
    await expect(logHabitEvent(db, habit.id, { value: 0 })).rejects.toBeInstanceOf(HabitValidationError);
    await expect(logHabitEvent(db, habit.id, { value: 2 })).rejects.toBeInstanceOf(HabitValidationError);
    await expect(logHabitEvent(db, habit.id, { value: 1, note: "Synthetic note" })).rejects.toBeInstanceOf(
      HabitValidationError,
    );
    expect(await storedEventsOf(habit.id)).toEqual([]);
  });

  it("HAB-007 AC6: an unknown habit is refused as not found", async () => {
    await expect(logHabitEvent(db, 987_654, { value: 1 })).rejects.toBeInstanceOf(HabitNotFoundError);
  });

  it("HAB-007 AC6: an archived habit cannot be ticked, and its earlier events stay stored", async () => {
    const habit = await createHabit(db, syntheticHabit("Archived"));
    const earlier = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-01-12T10:00:00Z" });
    await archiveHabit(db, habit.id);

    await expect(logHabitEvent(db, habit.id, { value: 1 })).rejects.toBeInstanceOf(HabitArchivedError);
    const rows = await storedEventsOf(habit.id);
    expect(rows.map((row) => row.id)).toEqual([earlier.id]);
  });

  it("HAB-007 AC4, AC9: a tick a year back keeps its full datetime and belongs to that owner's day", async () => {
    const habit = await createHabit(db, syntheticHabit("Long backfill"));
    const event = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2025-01-05T02:15:30+01:00" });
    expect(event.occurredAt.toISOString()).toBe("2025-01-05T01:15:30.000Z");
    expect(ownerDay(event.occurredAt)).toBe("2025-01-04");
  });

  it("HAB-007 AC8: a retry with the same external id stores nothing new and returns the original event", async () => {
    const habit = await createHabit(db, syntheticHabit("Retry"));
    const input = { value: 1, occurredAt: "2026-01-13T10:00:00Z", externalId: "synthetic-retry" };
    const original = await logHabitEvent(db, habit.id, input);
    expect(original.externalId).toBe("synthetic-retry");

    // A retry without its time is still the same event: the id, the habit and the value match.
    const retry = await logHabitEvent(db, habit.id, { value: 1, externalId: " synthetic-retry " });
    expect(retry).toEqual(original);
    expect(await storedEventsOf(habit.id)).toEqual([original]);
  });

  it("HAB-007 AC8: an id already used for another habit or for the opposite value is refused, not swallowed", async () => {
    const first = await createHabit(db, syntheticHabit("Reused id first"));
    const second = await createHabit(db, syntheticHabit("Reused id second"));
    const original = await logHabitEvent(db, first.id, { value: 1, externalId: "synthetic-reused" });

    for (const [habitId, value] of [[second.id, 1], [first.id, -1], [987_654, 1]] as const) {
      expect(
        await refusedFields(() => logHabitEvent(db, habitId, { value, externalId: "synthetic-reused" })),
      ).toEqual(["externalId"]);
    }
    expect(await storedEventsOf(first.id)).toEqual([original]);
    expect(await storedEventsOf(second.id)).toEqual([]);
  });

  it("HAB-007 AC8: two habits that race with one id store one event, and the other is refused", async () => {
    const habitsRacing = await Promise.all(
      ["Race one", "Race two"].map((label) => createHabit(db, syntheticHabit(label))),
    );
    const results = await Promise.allSettled(
      habitsRacing.map((habit) => logHabitEvent(db, habit.id, { value: 1, externalId: "synthetic-race-habits" })),
    );
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const refused = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(HabitValidationError);
  });

  it("HAB-007 AC8: retries that race each other store one event", async () => {
    const habit = await createHabit(db, syntheticHabit("Race"));
    const input = { value: 1, externalId: "synthetic-race" };
    const results = await Promise.all(Array.from({ length: 5 }, () => logHabitEvent(db, habit.id, input)));
    expect(new Set(results.map((event) => event.id)).size).toBe(1);
    expect(await storedEventsOf(habit.id)).toHaveLength(1);
  });

  it("HAB-007 AC8: a retry returns the original event after the habit was archived, and a new id is refused", async () => {
    const habit = await createHabit(db, syntheticHabit("Retry archived"));
    const original = await logHabitEvent(db, habit.id, { value: 1, externalId: "synthetic-then-archived" });
    await archiveHabit(db, habit.id);
    expect(await logHabitEvent(db, habit.id, { value: 1, externalId: "synthetic-then-archived" })).toEqual(original);
    await expect(
      logHabitEvent(db, habit.id, { value: 1, externalId: "synthetic-after-archive" }),
    ).rejects.toBeInstanceOf(HabitArchivedError);
  });

  it("HAB-007 AC8: ticks without an external id are never taken for retries", async () => {
    const habit = await createHabit(db, syntheticHabit("No external id"));
    const first = await logHabitEvent(db, habit.id, { value: 1 });
    const second = await logHabitEvent(db, habit.id, { value: 1 });
    expect(second.id).not.toBe(first.id);
    expect([first.externalId, second.externalId]).toEqual([null, null]);
  });

  it("HAB-007 AC8: an external id is 1 to 200 characters after trimming", async () => {
    const habit = await createHabit(db, syntheticHabit("External id limits"));
    const longest = "e".repeat(200);
    expect((await logHabitEvent(db, habit.id, { value: 1, externalId: longest })).externalId).toBe(longest);
    for (const externalId of ["", "   ", "e".repeat(201)]) {
      expect(await refusedFields(() => logHabitEvent(db, habit.id, { value: 1, externalId }))).toEqual(["externalId"]);
    }
    expect(await storedEventsOf(habit.id)).toHaveLength(1);
  });

  it("the habit row itself is never deleted by logging events", async () => {
    const habit = await createHabit(db, syntheticHabit("Kept"));
    await logHabitEvent(db, habit.id, { value: 1 });
    const [row] = await db.select().from(habits).where(eq(habits.id, habit.id));
    expect(row.id).toBe(habit.id);
  });
});
