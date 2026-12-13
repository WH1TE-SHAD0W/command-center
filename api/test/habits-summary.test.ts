import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import { habits } from "../src/schema/habits";
import { createHabit, logHabitEvent, routineSummary } from "../src/services/habits";
import { makeKey, seedJwks, signToken, TEST_TEAM_DOMAIN, type TestKey } from "./helpers/access";

// The Routines cards' figures (HAB-020). Synthetic habits only (the repository is public). The local
// D1 is shared within this file, so each test has a window of its own, and the tests run in the
// order of their windows. After a test, the habits it made are archived on the day its previous
// cycle starts, so no later window counts them. Dates are fixed by `now`; the route test uses the
// real clock and checks only the shape.
const db = createDb(env.DB);
const xp = [{ stat: CharacterStat.Mind }];

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Noon UTC on the day, so the owner's day is that day (HAB-008). */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** The habits a test made, with the day they are archived on after it. */
let made: { id: number; closes: string }[] = [];

afterEach(async () => {
  for (const { id, closes } of made) {
    await db.update(habits).set({ archivedAt: noon(closes) }).where(eq(habits.id, id));
  }
  made = [];
});

/** A synthetic habit whose creation day is set, so its slots start there (HAB-020 AC1). */
async function habitFrom(
  name: string,
  createdOn: string | null,
  today: string,
  overrides: Partial<Parameters<typeof createHabit>[1]> = {},
) {
  const habit = await createHabit(db, {
    name: `Synthetic ${name} habit`,
    kind: HabitKind.YesNo,
    kindConfig: {},
    schedule: HabitScheduleKind.EveryDay,
    scheduleConfig: {},
    xpEquation: xp,
    ...overrides,
  });
  if (createdOn) await db.update(habits).set({ createdAt: noon(createdOn) }).where(eq(habits.id, habit.id));
  made.push({ id: habit.id, closes: addDays(today, -59) });
  return habit;
}

describe("HAB-020 the Routines cards: the figures of the cycle and the one before", () => {
  it("HAB-020 AC3: with no due slot in the cycle the figures are zero, and there is no comparison", async () => {
    // Made today, so it has no slot in January 2026, and both cycles are empty.
    await habitFrom("Empty cards", null, "2026-01-31");
    const summary = await routineSummary(db, noon("2026-01-31"));
    expect(summary).toEqual({
      day: "2026-01-31",
      cycle: { dueSlots: 0, doneSlots: 0, points: 0, previous: null },
    });
  });

  it("HAB-020 AC1: a habit's slots stop at its archive day, and its points stay", async () => {
    const habit = await habitFrom("Archived mid-cycle", "2025-12-01", "2026-02-28");
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-02-05T10:00:00Z" });
    await db.update(habits).set({ archivedAt: noon("2026-02-15") }).where(eq(habits.id, habit.id));
    const summary = await routineSummary(db, noon("2026-02-28"));
    // The cycle runs from January 30. Slots run to February 14, the day before the archive day:
    // 16 of them, one done. The tick is in February, so no later test's window holds it.
    expect(summary.cycle).toMatchObject({ dueSlots: 16, doneSlots: 1, points: 1 });
  });

  it("HAB-020 AC1: the integrity counts the done share of the due slots, against the cycle before", async () => {
    const habit = await habitFrom("Daily integrity", "2026-02-01", "2026-04-30");
    for (let day = 1; day <= 10; day++) {
      const stamp = `2026-04-${String(day).padStart(2, "0")}T10:00:00Z`;
      await logHabitEvent(db, habit.id, { value: 1, occurredAt: stamp });
    }
    const summary = await routineSummary(db, noon("2026-04-30"));
    // Every day of April is a due slot for a daily habit; ten of them are ticked. The 30 days of
    // March before have 30 due slots and none done. Each tick earns the weight 1.
    expect(summary.cycle).toEqual({
      dueSlots: 30,
      doneSlots: 10,
      points: 10,
      previous: { dueSlots: 30, doneSlots: 0, points: 0 },
    });
  });

  it("HAB-020 AC5: no comparison when the 30 days before have no due slot", async () => {
    // Made on May 10, so the cycle to May 31 has 22 due slots and the cycle before has none.
    await habitFrom("Newly made", "2026-05-10", "2026-05-31");
    const summary = await routineSummary(db, noon("2026-05-31"));
    expect(summary.cycle).toEqual({ dueSlots: 22, doneSlots: 0, points: 0, previous: null });
  });

  it("HAB-020 AC2: points are the stored amounts of the cycle's events, and events outside both cycles are left out", async () => {
    // A rolling habit (2 in 7 days) earning mind 2 and physique 1 per tick, so each tick is 3 points.
    const habit = await habitFrom("Rolling points", "2026-06-01", "2026-07-31", {
      schedule: HabitScheduleKind.RollingWindow,
      scheduleConfig: { window: 7, n: 2 },
      xpEquation: [{ stat: CharacterStat.Mind, weight: 2 }, { stat: CharacterStat.Physique }],
    });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-05-01T10:00:00Z" }); // before both
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-06-20T10:00:00Z" }); // previous cycle
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-07-03T10:00:00Z" }); // this cycle
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-07-04T10:00:00Z" }); // this cycle
    const summary = await routineSummary(db, noon("2026-07-31"));
    expect(summary.cycle.points).toBe(6);
    expect(summary.cycle.previous?.points).toBe(3);
  });

  it("HAB-020 AC4: an N-in-window habit is due on each day until its quota of N is met in the window", async () => {
    // 2 in 7 days, ticked on August 3 and 4 only. The cycle runs from August 2. Due on August 2
    // (not ticked), August 3 and 4 (ticked), not on August 5 to 10 (the quota is met in the window),
    // and due again from August 11 to 31 (21 days). That is 24 due slots, 2 of them done.
    const habit = await habitFrom("Quota", "2026-07-01", "2026-08-31", {
      schedule: HabitScheduleKind.RollingWindow,
      scheduleConfig: { window: 7, n: 2 },
    });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-08-03T10:00:00Z" });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-08-04T10:00:00Z" });
    const summary = await routineSummary(db, noon("2026-08-31"));
    expect(summary.cycle).toMatchObject({ dueSlots: 24, doneSlots: 2 });
  });

  it("HAB-020 AC4: a weekdays habit is due on its weekday until it is ticked", async () => {
    // Mondays: the cycle from November 1 has five (2, 9, 16, 23, 30), one ticked; October has four.
    const habit = await habitFrom("Mondays", "2026-02-01", "2026-11-30", {
      schedule: HabitScheduleKind.Weekdays,
      scheduleConfig: { days: [1] },
    });
    await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-11-09T10:00:00Z" });
    const summary = await routineSummary(db, noon("2026-11-30"));
    expect(summary.cycle).toEqual({
      dueSlots: 5,
      doneSlots: 1,
      points: 1,
      previous: { dueSlots: 4, doneSlots: 0, points: 0 },
    });
  });
});

describe("HAB-020 the summary route for the Routines cards", () => {
  let key: TestKey;
  let headers: Record<string, string>;

  beforeAll(async () => {
    key = await makeKey("kid-habits-summary");
    await seedJwks(env.OAUTH_KV, TEST_TEAM_DOMAIN, [key.publicJwk]);
    headers = { "Cf-Access-Jwt-Assertion": await signToken(key) };
  });

  it("HAB-020 AC1: GET /api/habits/summary answers the cycle figures with the owner's day", async () => {
    // Runs on the real clock, so it checks the shape and that a habit made today is due today.
    await createHabit(db, {
      name: "Synthetic route summary habit",
      kind: "yes_no",
      schedule: "every_day",
      xpEquation: [{ stat: "mind" }],
    });
    const res = await createApp().request("/api/habits/summary", { headers }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { day: string; cycle: Record<string, unknown> };
    expect(body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.cycle).toMatchObject({ points: 0, previous: null });
    expect(body.cycle.dueSlots).toBeGreaterThanOrEqual(1);
  });
});
