import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import {
  archiveHabit,
  createHabit,
  type DayHabit,
  HabitValidationError,
  listHabitsForDay,
  listTodayHabits,
  logHabitEvent,
} from "../src/services/habits";

// Today's list: every active habit for one owner's day, with its tick state and due flag (#119).
// Synthetic habits only (the repository is public). The local D1 is shared by the tests in this file,
// so every test builds its own habits, uses days of its own, and reads its habits back by id.
const db = createDb(env.DB);

const xp = [{ stat: CharacterStat.Mind }];

function habitInput(label: string, overrides: Partial<Parameters<typeof createHabit>[1]> = {}) {
  return {
    name: `Synthetic ${label} habit`,
    kind: HabitKind.YesNo,
    kindConfig: {},
    schedule: HabitScheduleKind.EveryDay,
    scheduleConfig: {},
    xpEquation: xp,
    ...overrides,
  };
}

/** The list entry of one habit on one day. */
async function entryFor(day: string, id: number): Promise<DayHabit> {
  const found = (await listHabitsForDay(db, day)).find((habit) => habit.id === id);
  if (!found) throw new Error(`habit ${id} is not in the list for ${day}`);
  return found;
}

describe("HAB-009 today's list: every active habit, in manual order", () => {
  it("HAB-009 AC1: lists the active habits in manual order and leaves out archived ones", async () => {
    const late = await createHabit(db, habitInput("List late", { sortPosition: 5 }));
    const early = await createHabit(db, habitInput("List early", { sortPosition: 1 }));
    const archived = await createHabit(db, habitInput("List archived", { sortPosition: 0 }));
    await archiveHabit(db, archived.id);

    const list = await listHabitsForDay(db, "2026-04-02");
    const ids = [late.id, early.id, archived.id];
    expect(list.filter((habit) => ids.includes(habit.id)).map((habit) => habit.id)).toEqual([
      early.id,
      late.id,
    ]);
  });

  it("HAB-009 AC1: a habit with no events is listed, not ticked, and not done", async () => {
    const habit = await createHabit(db, habitInput("Untouched"));
    expect(await entryFor("2026-04-02", habit.id)).toMatchObject({
      count: 0,
      completion: 0,
      done: false,
    });
  });
});

describe("HAB-009 tick state: not ticked, done, or the count against the target", () => {
  it("HAB-009 AC1: a counted habit shows its count against the target until it is done", async () => {
    const habit = await createHabit(
      db,
      habitInput("Counted state", {
        kind: HabitKind.Counted,
        kindConfig: { target: 3, unit: "glasses" },
      }),
    );
    const day = "2026-04-03";
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-03T10:00:00Z" });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-03T11:00:00Z" });

    expect(await entryFor(day, habit.id)).toMatchObject({ count: 2, completion: 2 / 3, done: false });

    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-03T12:00:00Z" });
    expect(await entryFor(day, habit.id)).toMatchObject({ count: 3, completion: 1, done: true });

    await logHabitEvent(db, habit.id, { value: -1, occurredAt: "2026-04-03T13:00:00Z" });
    expect(await entryFor(day, habit.id)).toMatchObject({ count: 2, completion: 2 / 3, done: false });
  });

  it("HAB-009 AC1: a yes/no habit is done after one tick, and a second tick stays done at 1", async () => {
    const habit = await createHabit(db, habitInput("Yes no state"));
    const day = "2026-04-04";
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-04T09:00:00Z" });
    expect(await entryFor(day, habit.id)).toMatchObject({ count: 1, completion: 1, done: true });

    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-04T09:05:00Z" });
    expect(await entryFor(day, habit.id)).toMatchObject({ count: 2, completion: 1, done: true });
  });
});

describe("HAB-009 due flag from the schedule (HAB-002 AC4)", () => {
  it("HAB-009 AC1: an every-day habit is due every day, even once it is done", async () => {
    const habit = await createHabit(db, habitInput("Every day due"));
    const day = "2026-04-05";
    expect((await entryFor(day, habit.id)).due).toBe(true);

    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-05T08:00:00Z" });
    expect(await entryFor(day, habit.id)).toMatchObject({ done: true, due: true });
  });

  it("HAB-009 AC1: a weekdays habit is due on its weekday until it is ticked, and not on other days", async () => {
    // 2026-03-10 is a Tuesday and 2026-03-11 a Wednesday.
    const habit = await createHabit(
      db,
      habitInput("Tuesdays", {
        schedule: HabitScheduleKind.Weekdays,
        scheduleConfig: { days: [2] },
      }),
    );
    expect((await entryFor("2026-03-10", habit.id)).due).toBe(true);
    expect((await entryFor("2026-03-11", habit.id)).due).toBe(false);

    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-10T12:00:00Z" });
    expect(await entryFor("2026-03-10", habit.id)).toMatchObject({ done: true, due: false });
    expect((await entryFor("2026-03-17", habit.id)).due).toBe(true);
  });

  it("HAB-009 AC1: a rolling 7-day habit is due while its trailing window, counting today, is below N", async () => {
    const habit = await createHabit(
      db,
      habitInput("Rolling seven", {
        schedule: HabitScheduleKind.RollingWindow,
        scheduleConfig: { window: 7, n: 2 },
      }),
    );
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-01T12:00:00Z" });
    expect((await entryFor("2026-04-01", habit.id)).due).toBe(true);

    // The 04-01 tick is still in the window on 04-07, so two ticks meet N and the habit is not due.
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-07T12:00:00Z" });
    expect(await entryFor("2026-04-07", habit.id)).toMatchObject({ count: 1, due: false });

    // On 04-08 the window starts on 04-02, so the 04-01 tick has left it and the habit is due again.
    expect((await entryFor("2026-04-08", habit.id)).due).toBe(true);
  });

  it("HAB-009 AC1: a past day's window ends at that day, so a later tick does not count", async () => {
    const habit = await createHabit(
      db,
      habitInput("Rolling past", {
        schedule: HabitScheduleKind.RollingWindow,
        scheduleConfig: { window: 7, n: 2 },
      }),
    );
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-11T12:00:00Z" });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-13T12:00:00Z" });
    // Viewing 04-12, the window is 04-06..04-12: only the 04-11 tick counts, so the habit is due.
    expect((await entryFor("2026-04-12", habit.id)).due).toBe(true);
    // Viewing 04-13 the two ticks meet N; the 04-13 one is inside that day's window.
    expect((await entryFor("2026-04-13", habit.id)).due).toBe(false);
  });

  it("HAB-009 AC1: a 30-day window counts back 30 days, and an earlier tick drops out of it", async () => {
    const habit = await createHabit(
      db,
      habitInput("Rolling thirty", {
        schedule: HabitScheduleKind.RollingWindow,
        scheduleConfig: { window: 30, n: 2 },
      }),
    );
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-01T12:00:00Z" });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-25T12:00:00Z" });
    // 03-30 counts 03-01..03-30, which holds both ticks.
    expect(await entryFor("2026-03-30", habit.id)).toMatchObject({ due: false });
    // 03-31 counts 03-02..03-31, so the 03-01 tick has dropped out.
    expect(await entryFor("2026-03-31", habit.id)).toMatchObject({ due: true });
  });
});

describe("HAB-009 the owner's day", () => {
  it("HAB-009 AC1: a tick at 01:30 UTC on 2026-03-11 counts on the owner's day 2026-03-10", async () => {
    const habit = await createHabit(db, habitInput("Cutoff day"));
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-11T01:30:00Z" });

    expect(await entryFor("2026-03-10", habit.id)).toMatchObject({ count: 1, done: true });
    expect(await entryFor("2026-03-11", habit.id)).toMatchObject({ count: 0, done: false });
  });

  it("HAB-009 AC1: today's list is the owner's day of the given instant", async () => {
    const habit = await createHabit(db, habitInput("Today cutoff"));
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-03-11T01:30:00Z" });

    const today = await listTodayHabits(db, new Date("2026-03-11T01:30:00Z"));
    expect(today.day).toBe("2026-03-10");
    expect(today.habits.find((entry) => entry.id === habit.id)).toMatchObject({ count: 1, done: true });
  });

  it("HAB-009 AC1: a day that is not YYYY-MM-DD is refused with a field-level error", async () => {
    await expect(listHabitsForDay(db, "2026-3-1")).rejects.toBeInstanceOf(HabitValidationError);
  });
});

describe("HAB-009 nothing is ever missed, and no streak is shown", () => {
  it("HAB-009 AC2: a due habit that is not done is not marked missed, and no streak field exists", async () => {
    const habit = await createHabit(db, habitInput("Not missed", { schedule: HabitScheduleKind.EveryDay }));
    const entry = await entryFor("2026-04-09", habit.id);

    expect(entry).toMatchObject({ due: true, done: false });
    expect(Object.keys(entry).sort()).toEqual(
      [
        "completion",
        "count",
        "description",
        "due",
        "done",
        "id",
        "kind",
        "kindConfig",
        "name",
        "schedule",
        "sortPosition",
      ].sort(),
    );
    expect(entry).not.toHaveProperty("missed");
    expect(entry).not.toHaveProperty("streak");
  });
});
