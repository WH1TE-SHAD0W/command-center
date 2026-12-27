import { createScheduledController, env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { modules } from "../src/modules";
import { createScheduledHandler, runSchedule, schedule, type ScheduleEntry } from "../src/schedule";
import worker from "../src/worker";

const listed = [{ name: "alpha" }, { name: "beta" }];

/** A synthetic cron firing. */
const firing = () =>
  createScheduledController({ scheduledTime: new Date("2026-03-11T12:00:00Z"), cron: "*/5 * * * *" });

/** An entry that writes `<module>.<name>` to `ran` when it runs. */
function recording(ran: string[], module: string, name: string): ScheduleEntry {
  return { module, name, run: async () => void ran.push(`${module}.${name}`) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PLT-015 #104 scheduled work", () => {
  it("PLT-015 AC1: the API worker exports a scheduled() handler that completes with the real entries", async () => {
    const error = vi.spyOn(console, "error");
    await expect(worker.scheduled(firing(), env)).resolves.toBeUndefined();
    expect(error).not.toHaveBeenCalled();
  });

  it("PLT-015 AC2: an entry of a module that is not listed never runs", async () => {
    const ran: string[] = [];
    const entries = [recording(ran, "alpha", "sync"), recording(ran, "unlisted", "sync")];
    await createScheduledHandler(entries, listed)(firing(), env);
    expect(ran).toEqual(["alpha.sync"]);
  });

  it("PLT-015 AC2: every entry in schedule.ts belongs to a module listed in modules.ts", () => {
    const names = modules.map((module) => module.name);
    expect(schedule.filter((entry) => !names.includes(entry.module))).toEqual([]);
  });

  it("PLT-015 AC3: a synthetic event runs each listed entry once, with the worker's bindings", async () => {
    const ran: string[] = [];
    const seen: unknown[] = [];
    const entries: ScheduleEntry[] = [
      recording(ran, "alpha", "sync"),
      recording(ran, "alpha", "prune"),
      { module: "beta", name: "read", run: async (bindings) => void seen.push(bindings.DB) },
    ];
    await createScheduledHandler(entries, listed)(firing(), env);
    expect(ran).toEqual(["alpha.sync", "alpha.prune"]);
    expect(seen).toEqual([env.DB]);
  });

  it("PLT-015 AC3: entries run in list order, and the handler waits for each", async () => {
    const order: string[] = [];
    const slow: ScheduleEntry = {
      module: "alpha",
      name: "slow",
      run: async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push("alpha.slow");
      },
    };
    await createScheduledHandler([slow, recording(order, "beta", "fast")], listed)(firing(), env);
    expect(order).toEqual(["alpha.slow", "beta.fast"]);
  });

  it("PLT-015 Default: an entry that throws is recorded and does not stop the others", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const ran: string[] = [];
    const entries: ScheduleEntry[] = [
      {
        module: "alpha",
        name: "sync",
        run: () => {
          throw new TypeError("synthetic failure");
        },
      },
      { module: "alpha", name: "prune", run: () => Promise.reject(new Error("synthetic failure")) },
      recording(ran, "beta", "sync"),
    ];
    await expect(createScheduledHandler(entries, listed)(firing(), env)).resolves.toBeUndefined();
    expect(ran).toEqual(["beta.sync"]);
    expect(error.mock.calls).toEqual([
      ["schedule.entry_failed module=alpha entry=sync error=TypeError"],
      ["schedule.entry_failed module=alpha entry=prune error=Error"],
    ]);
  });

  it("PLT-015 Default: the record holds the error's name, never its message or a thrown value", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const entries: ScheduleEntry[] = [
      {
        module: "alpha",
        name: "sync",
        run: () => Promise.reject(new Error("synthetic personal text: someone@example.test")),
      },
      { module: "beta", name: "sync", run: () => Promise.reject("synthetic raw value") },
    ];
    const failures = await runSchedule(env, entries, listed);
    expect(failures).toEqual([
      { module: "alpha", entry: "sync", error: "Error" },
      { module: "beta", entry: "sync", error: "NonError" },
    ]);
    const recorded = JSON.stringify([failures, error.mock.calls]);
    expect(recorded).not.toContain("example.test");
    expect(recorded).not.toContain("raw value");
  });
});
