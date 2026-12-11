import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { CharacterStat } from "../src/enums/character-stat";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import { pointsCalculation, weightPoints } from "../src/kinds/habits/points";
import { createHabit, logHabitEvent } from "../src/services/habits";

// The points calculation (HAB-010). Synthetic habits only (the repository is public). The local
// D1 is shared by the tests in this file, so every test builds its own habit.
const db = createDb(env.DB);

function syntheticHabit(label: string, overrides: Record<string, unknown> = {}) {
  return {
    name: `Synthetic ${label} habit`,
    kind: HabitKind.YesNo,
    schedule: HabitScheduleKind.EveryDay,
    xpEquation: [{ stat: CharacterStat.Physique, weight: 2 }, { stat: CharacterStat.Mind }],
    ...overrides,
  };
}

describe("habit points: a swappable calculation that is the weight for now", () => {
  it("HAB-010 AC1: the calculation in use is behind the interface, and is replaceable", () => {
    expect(pointsCalculation).toBe(weightPoints);
    expect(typeof pointsCalculation.amounts).toBe("function");
  });

  it("HAB-010 AC2: a tick earns each stat's weight, and nothing else (no rarity, difficulty or importance)", () => {
    expect(
      weightPoints.amounts(
        [
          { stat: CharacterStat.Physique, weight: 2.5 },
          { stat: CharacterStat.Mind, weight: 1 },
        ],
        1,
      ),
    ).toEqual([
      { stat: CharacterStat.Physique, amount: 2.5 },
      { stat: CharacterStat.Mind, amount: 1 },
    ]);
  });

  it("HAB-010 AC2: a weight of exactly 100 earns exactly 100, the boundary of the limit", () => {
    expect(weightPoints.amounts([{ stat: CharacterStat.Values, weight: 100 }], 1)).toEqual([
      { stat: CharacterStat.Values, amount: 100 },
    ]);
  });

  it("HAB-010 AC3: a tick beyond the schedule still earns points", async () => {
    // A three-times-in-seven-days habit: the fourth tick in the window is past its quota, and still
    // earns the weight.
    const habit = await createHabit(
      db,
      syntheticHabit("Beyond schedule", {
        kind: HabitKind.YesNo,
        schedule: HabitScheduleKind.RollingWindow,
        scheduleConfig: { window: 7, n: 3 },
        xpEquation: [{ stat: CharacterStat.Social, weight: 1.5 }],
      }),
    );
    const instants = [
      "2026-04-01T10:00:00Z",
      "2026-04-02T10:00:00Z",
      "2026-04-03T10:00:00Z",
      "2026-04-04T10:00:00Z",
    ];
    for (const occurredAt of instants) {
      const event = await logHabitEvent(db, habit.id, { value: 1, occurredAt });
      expect(event.amounts).toEqual([{ stat: CharacterStat.Social, amount: 1.5 }]);
    }
  });

  it("HAB-010 AC4: points are decimals, stored as they are, and an untick's points are negative", async () => {
    const habit = await createHabit(
      db,
      syntheticHabit("Decimals", { xpEquation: [{ stat: CharacterStat.Craft, weight: 0.125 }] }),
    );
    const tick = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-05T10:00:00Z" });
    const untick = await logHabitEvent(db, habit.id, { value: -1, occurredAt: "2026-04-05T10:01:00Z" });
    expect(tick.amounts).toEqual([{ stat: CharacterStat.Craft, amount: 0.125 }]);
    expect(untick.amounts).toEqual([{ stat: CharacterStat.Craft, amount: -0.125 }]);
  });

  it("HAB-010 AC4: a fractional weight is kept as a decimal, not rounded when stored", async () => {
    const habit = await createHabit(
      db,
      syntheticHabit("Fraction", { xpEquation: [{ stat: CharacterStat.Finance, weight: 0.25 }] }),
    );
    const event = await logHabitEvent(db, habit.id, { value: 1, occurredAt: "2026-04-06T10:00:00Z" });
    expect(event.amounts).toEqual([{ stat: CharacterStat.Finance, amount: 0.25 }]);
  });

  it("HAB-010 AC5: there is no weekly-maximum scaling, so the points do not shrink with N", () => {
    // A 7/N scaling would make the amount 7/3 of the weight for a three-in-seven habit; it is not applied.
    const [amount] = weightPoints.amounts([{ stat: CharacterStat.Mind, weight: 3 }], 1);
    expect(amount.amount).toBe(3);
  });
});
