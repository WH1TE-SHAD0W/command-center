import { describe, expect, it } from "vitest";
import { DAY_CUTOFF_HOUR, OWNER_TIME_ZONE, ownerDay } from "../src/time/day";

// Synthetic instants only. Dublin is UTC+0 (GMT) until the last Sunday of March, then UTC+1 (IST)
// until the last Sunday of October. In 2026 those Sundays are 2026-03-29 and 2026-10-25.

describe("#68 owner's day boundary helper", () => {
  it("PLT-014 AC1: 01:30 on 2026-03-11 gives the previous day, 2026-03-10", () => {
    expect(ownerDay(new Date("2026-03-11T01:30:00Z"))).toBe("2026-03-10");
  });

  it("PLT-014 AC1: an instant after the cutoff gives its own calendar day", () => {
    expect(ownerDay(new Date("2026-03-11T12:00:00Z"))).toBe("2026-03-11");
  });

  it("PLT-014 AC1: the result is YYYY-MM-DD, and the constants are Europe/Dublin and 03:00", () => {
    expect(ownerDay(new Date("2026-06-15T09:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(OWNER_TIME_ZONE).toBe("Europe/Dublin");
    expect(DAY_CUTOFF_HOUR).toBe(3);
  });

  it("PLT-014 AC2: at 02:59 and 03:00 on the March change (2026-03-29), one minute apart", () => {
    // 02:59 IST (UTC+1) is 01:59Z: still the previous day. 03:00 IST is 02:00Z: the new day.
    expect(ownerDay(new Date("2026-03-29T01:59:00Z"))).toBe("2026-03-28");
    expect(ownerDay(new Date("2026-03-29T02:00:00Z"))).toBe("2026-03-29");
  });

  it("PLT-014 AC2: at 02:59 and 03:00 on the October change (2026-10-25), one minute apart", () => {
    // 02:59 GMT (UTC+0) is 02:59Z: still the previous day. 03:00 GMT is 03:00Z: the new day.
    expect(ownerDay(new Date("2026-10-25T02:59:00Z"))).toBe("2026-10-24");
    expect(ownerDay(new Date("2026-10-25T03:00:00Z"))).toBe("2026-10-25");
  });

  it("PLT-014 AC2: at midnight on both change days, the day is the previous one", () => {
    // Midnight IST on 2026-03-29 is 2026-03-28T23:00Z; 00:59 IST is still 2026-03-28.
    expect(ownerDay(new Date("2026-03-28T23:00:00Z"))).toBe("2026-03-28");
    expect(ownerDay(new Date("2026-03-28T23:59:00Z"))).toBe("2026-03-28");
    // Midnight IST on 2026-10-25 is 2026-10-24T23:00Z; 00:59 IST is still 2026-10-24.
    expect(ownerDay(new Date("2026-10-24T23:00:00Z"))).toBe("2026-10-24");
    expect(ownerDay(new Date("2026-10-24T23:59:00Z"))).toBe("2026-10-24");
  });

  it("PLT-014 AC4: the helper is the function in api/src/time/day.ts", () => {
    expect(typeof ownerDay).toBe("function");
  });

  it("PLT-014 AC1: an invalid instant is refused", () => {
    expect(() => ownerDay(new Date("not a date"))).toThrow(RangeError);
  });
});
