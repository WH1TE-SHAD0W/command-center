import { describe, expect, it } from "vitest";
import { TargetStatus } from "../src/enums/target-status";
import type { CheckKindDefinition } from "../src/kinds/watchtower/check-kind";
import { checkKinds, parseCheckKind } from "../src/kinds/watchtower/check-kinds";
import { targetStatus } from "../src/kinds/watchtower/status";

describe("#105 watchtower check kinds (WTC-005)", () => {
  it("WTC-005 AC1: HTTPS is the only kind in the map, and it is up when its check succeeded", () => {
    expect(Object.keys(checkKinds)).toEqual(["https"]);
    expect(checkKinds.https.isUp({ ok: true })).toBe(true);
    expect(checkKinds.https.isUp({ ok: false })).toBe(false);
  });

  it("WTC-005 AC2: a map entry is all a kind needs to be accepted", () => {
    for (const kind of Object.keys(checkKinds)) {
      expect(parseCheckKind(kind)).toEqual({ ok: true, kind });
    }
  });

  it("WTC-005 AC2: a new kind brings its own rule, and the status mapping takes it unchanged", () => {
    // A synthetic kind that is up when its check fails, for example a port that must stay closed.
    const closedPort: CheckKindDefinition = { isUp: (check) => !check.ok };
    const extended = { ...checkKinds, closed_port: closedPort };
    const state = { lastCheck: { ok: false }, paused: false };
    expect(targetStatus(extended.closed_port, state)).toBe(TargetStatus.Up);
    expect(targetStatus(extended.https, state)).toBe(TargetStatus.Down);
  });

  it("WTC-005 AC3: an unknown kind key is refused, without echoing it", () => {
    const refused = { ok: false, message: "unknown check kind" };
    for (const kind of ["ping", "HTTPS", "", "toString", "__proto__", null, undefined, 1, ["https"]]) {
      expect(parseCheckKind(kind)).toEqual(refused);
    }
  });
});

describe("#105 target status (WTC-006)", () => {
  const https = checkKinds.https;

  it("WTC-006 AC1: the status is exactly up, down or no_data", () => {
    expect(Object.values(TargetStatus)).toEqual(["up", "down", "no_data"]);
  });

  it("WTC-006 AC1: the status is taken from the last check", () => {
    expect(targetStatus(https, { lastCheck: { ok: true }, paused: false })).toBe("up");
    expect(targetStatus(https, { lastCheck: { ok: false }, paused: false })).toBe("down");
  });

  it("WTC-006 AC2: a target that was never checked is no_data", () => {
    expect(targetStatus(https, { lastCheck: null, paused: false })).toBe("no_data");
  });

  it("WTC-006 AC2: a paused monitor is no_data, whatever its last check said", () => {
    expect(targetStatus(https, { lastCheck: { ok: true }, paused: true })).toBe("no_data");
    expect(targetStatus(https, { lastCheck: { ok: false }, paused: true })).toBe("no_data");
    expect(targetStatus(https, { lastCheck: null, paused: true })).toBe("no_data");
  });
});
