import { describe, it, expect } from "vitest";
import { HabitKind } from "../src/enums/habit-kind";
import { HabitScheduleKind } from "../src/enums/habit-schedule-kind";
import { habitKinds, parseHabitKind } from "../src/kinds/habits/habit-kinds";
import { habitSchedules, parseHabitSchedule } from "../src/kinds/habits/habit-schedules";

describe("#115 habit kinds (HAB-001)", () => {
  it("HAB-001 AC1: the kinds are exactly yes/no and counted, one registry entry each", () => {
    expect(Object.values(HabitKind).sort()).toEqual(["counted", "yes_no"]);
    expect(Object.keys(habitKinds).sort()).toEqual(["counted", "yes_no"]);
  });

  it("HAB-001 AC2: a counted config holds a target and an optional unit", () => {
    expect(parseHabitKind("counted", { target: 8, unit: "glasses" }).ok).toBe(true);
    expect(parseHabitKind("counted", { target: 8 }).ok).toBe(true);
  });

  it("HAB-001 AC3: a yes/no day is done or not done, clamped from the event sum", () => {
    const yesNo = habitKinds[HabitKind.YesNo];
    expect(yesNo.completion({}, 1)).toBe(1);
    expect(yesNo.completion({}, 0)).toBe(0);
    expect(yesNo.completion({}, -1)).toBe(0);
    expect(yesNo.completion({}, 3)).toBe(1);
  });

  it("HAB-001 AC3: a counted day's completion is count ÷ target, capped at 1, and a count above target is kept", () => {
    const counted = habitKinds[HabitKind.Counted];
    expect(counted.completion({ target: 8 }, 4)).toBe(0.5);
    expect(counted.completion({ target: 8 }, 12)).toBe(1);
  });

  it("HAB-001 AC4: an unknown kind is refused with a field-level error", () => {
    const result = parseHabitKind("streak", {});
    expect(result).toMatchObject({ ok: false, field: "kind" });
  });

  it("HAB-001 AC4: a target outside 1..1000, a unit over 24 characters, or a mismatched config is refused", () => {
    expect(parseHabitKind("counted", { target: 0 })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitKind("counted", { target: 1001 })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitKind("counted", { target: 2.5 })).toMatchObject({ ok: false, field: "config" });
    expect(
      parseHabitKind("counted", { target: 8, unit: "x".repeat(25) }),
    ).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitKind("yes_no", { target: 8 })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitKind("counted", { target: 8, extra: true })).toMatchObject({
      ok: false,
      field: "config",
    });
  });
});

describe("#115 habit schedule kinds (HAB-002)", () => {
  it("HAB-002 AC1: the schedule kinds are exactly every day, weekdays and rolling window", () => {
    expect(Object.values(HabitScheduleKind).sort()).toEqual(["every_day", "rolling_window", "weekdays"]);
    expect(Object.keys(habitSchedules).sort()).toEqual(["every_day", "rolling_window", "weekdays"]);
  });

  it("HAB-002 AC2: a weekdays schedule holds one to seven distinct weekdays", () => {
    expect(parseHabitSchedule("weekdays", { days: [1, 3, 5] }).ok).toBe(true);
    expect(parseHabitSchedule("weekdays", { days: [1, 2, 3, 4, 5, 6, 7] }).ok).toBe(true);
    expect(parseHabitSchedule("weekdays", { days: [] })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitSchedule("weekdays", { days: [1, 1] })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitSchedule("weekdays", { days: [0] })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitSchedule("weekdays", { days: [8] })).toMatchObject({ ok: false, field: "config" });
  });

  it("HAB-002 AC2: a rolling window holds a window of 7 or 30 and an N from 1 to the window length", () => {
    expect(parseHabitSchedule("rolling_window", { window: 30, n: 2 }).ok).toBe(true);
    expect(parseHabitSchedule("rolling_window", { window: 7, n: 7 }).ok).toBe(true);
    expect(parseHabitSchedule("rolling_window", { window: 14, n: 2 })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitSchedule("rolling_window", { window: 7, n: 0 })).toMatchObject({ ok: false, field: "config" });
    expect(parseHabitSchedule("rolling_window", { window: 7, n: 8 })).toMatchObject({ ok: false, field: "config" });
  });

  it("HAB-002 AC2: an unknown schedule kind, or a config that does not match its kind, is refused", () => {
    expect(parseHabitSchedule("irregular", {})).toMatchObject({ ok: false, field: "schedule" });
    expect(parseHabitSchedule("every_day", { days: [1] })).toMatchObject({ ok: false, field: "config" });
  });

  it("HAB-002 AC4: every-day habits are due every day", () => {
    const daily = habitSchedules[HabitScheduleKind.EveryDay];
    const ctx = { isoWeekday: 3, doneToday: true, netCountInWindow: 9 };
    expect(daily.isDue({}, ctx)).toBe(true);
  });

  it("HAB-002 AC4: a weekdays habit is due on its weekdays while not yet done that day", () => {
    const weekdays = habitSchedules[HabitScheduleKind.Weekdays];
    const config = { days: [1, 3] };
    expect(weekdays.isDue(config, { isoWeekday: 1, doneToday: false, netCountInWindow: 0 })).toBe(true);
    expect(weekdays.isDue(config, { isoWeekday: 1, doneToday: true, netCountInWindow: 0 })).toBe(false);
    expect(weekdays.isDue(config, { isoWeekday: 2, doneToday: false, netCountInWindow: 0 })).toBe(false);
  });

  it("HAB-002 AC4: a rolling-window habit is due while its net count in the window, including today, is below N", () => {
    const rolling = habitSchedules[HabitScheduleKind.RollingWindow];
    const config = { window: 30, n: 2 };
    expect(rolling.isDue(config, { isoWeekday: 1, doneToday: false, netCountInWindow: 1 })).toBe(true);
    expect(rolling.isDue(config, { isoWeekday: 1, doneToday: false, netCountInWindow: 2 })).toBe(false);
  });
});

describe("#115 boundary values (HAB-001, HAB-002)", () => {
  it("HAB-001 AC4: a target of exactly 1 and exactly 1000 is accepted", () => {
    expect(parseHabitKind("counted", { target: 1 }).ok).toBe(true);
    expect(parseHabitKind("counted", { target: 1000 }).ok).toBe(true);
  });

  it("HAB-001 AC2: a unit of exactly 24 characters is accepted, and one character more is refused", () => {
    expect(parseHabitKind("counted", { target: 8, unit: "x".repeat(24) }).ok).toBe(true);
    expect(parseHabitKind("counted", { target: 8, unit: "x".repeat(25) })).toMatchObject({
      ok: false,
      field: "config",
    });
  });

  it("HAB-001 AC2: the unit is optional, so a counted habit without one is accepted", () => {
    expect(parseHabitKind("counted", { target: 8 }).ok).toBe(true);
  });

  it("HAB-002 AC2: a weekdays schedule accepts exactly one day", () => {
    expect(parseHabitSchedule("weekdays", { days: [7] }).ok).toBe(true);
  });

  it("HAB-002 AC2: a rolling window accepts N of exactly 1, and refuses N one over a 30-day window", () => {
    expect(parseHabitSchedule("rolling_window", { window: 30, n: 1 }).ok).toBe(true);
    expect(parseHabitSchedule("rolling_window", { window: 30, n: 31 })).toMatchObject({
      ok: false,
      field: "config",
    });
  });
});
