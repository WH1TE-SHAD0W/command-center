import { beforeAll, describe, expect, it, vi } from "vitest";
import { createWorker } from "../src/app";
import { registerHabitTools } from "../src/mcp/habits";
import { connect, mcp, rpcResult } from "./helpers/oauth";

// The habits MCP tools, called over /mcp with the real module list. Synthetic habits only (the
// repository is public). Each test builds its own habits, with names of its own.
const worker = createWorker();
let token: string;

type ToolResult = { content: { type: string; text: string }[]; isError?: boolean };

async function tool(name: string, args: object) {
  const res = await mcp(worker, "tools/call", { name, arguments: args }, token);
  const { result, error } = await rpcResult<ToolResult>(res);
  const text = result?.content[0]?.text ?? JSON.stringify(error);
  return { failed: Boolean(error ?? result?.isError), text };
}

const ok = async (name: string, args: object) => {
  const { failed, text } = await tool(name, args);
  expect(failed, text).toBe(false);
  return JSON.parse(text);
};

const syntheticHabit = (name: string, extra: object = {}) => ({
  name,
  kind: "counted",
  kindConfig: { target: 8, unit: "glasses" },
  schedule: "every_day",
  xpEquation: [{ stat: "physique" }, { stat: "mind", weight: 3 }],
  ...extra,
});

describe("habit MCP tools", () => {
  beforeAll(async () => {
    token = (await connect(worker)).access_token;
  });

  it("HAB-007 AC8: the five habit tools are listed, and log_habit_event takes an optional externalId", async () => {
    const res = await mcp(worker, "tools/list", {}, token);
    const { result } = await rpcResult<{ tools: { name: string; inputSchema: { properties: object; required?: string[] } }[] }>(res);
    const names = result!.tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(["list_habits", "create_habit", "update_habit", "archive_habit", "log_habit_event"]));
    const log = result!.tools.find((t) => t.name === "log_habit_event")!;
    expect(Object.keys(log.inputSchema.properties).sort()).toEqual(["externalId", "id", "occurredAt", "value"]);
    expect(log.inputSchema.required).not.toContain("externalId");
  });

  it("list returns every habit, archived ones included, in sort order", async () => {
    const late = await ok("create_habit", syntheticHabit("Synthetic list late", { sortPosition: 2 }));
    const early = await ok("create_habit", syntheticHabit("Synthetic list early", { sortPosition: 1 }));
    await ok("archive_habit", { id: late.id });

    const { habits } = await ok("list_habits", {});
    const mine = habits.filter((h: { name: string }) => h.name.startsWith("Synthetic list "));
    expect(mine.map((h: { id: number }) => h.id)).toEqual([early.id, late.id]);
    expect(mine[0].archivedAt).toBeNull();
    expect(mine[1].archivedAt).not.toBeNull();
  });

  it("create stores the habit with its schedule and XP equation, and defaults the weight to 1", async () => {
    const created = await ok("create_habit", {
      name: "Synthetic create habit",
      kind: "yes_no",
      schedule: "weekdays",
      scheduleConfig: { days: [1, 3] },
      xpEquation: [{ stat: "craft" }],
    });
    expect(created).toMatchObject({
      name: "Synthetic create habit",
      kind: "yes_no",
      schedule: "weekdays",
      scheduleConfig: { days: [1, 3] },
      xpEquation: [{ stat: "craft", weight: 1 }],
      icon: null,
    });
  });

  it("update changes only the given fields", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic update before"));
    const updated = await ok("update_habit", { id: created.id, name: "Synthetic update after" });
    expect(updated).toMatchObject({
      id: created.id,
      name: "Synthetic update after",
      kind: "counted",
      kindConfig: { target: 8, unit: "glasses" },
    });
    expect(updated.xpEquation).toEqual(created.xpEquation);
  });

  it("archive keeps the habit, marks it archived, and a second archive is harmless", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic archive habit"));
    const archived = await ok("archive_habit", { id: created.id });
    expect(archived.archivedAt).not.toBeNull();
    const again = await ok("archive_habit", { id: created.id });
    expect(again.archivedAt).toBe(archived.archivedAt);
  });

  it("a tick and an untick are signed events whose points come from the XP equation", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic tick habit"));
    const tick = await ok("log_habit_event", { id: created.id, value: 1 });
    expect(tick).toMatchObject({ habitId: created.id, value: 1 });
    expect(tick.amounts).toEqual([
      { stat: "physique", amount: 1 },
      { stat: "mind", amount: 3 },
    ]);
    const untick = await ok("log_habit_event", { id: created.id, value: -1 });
    expect(untick).toMatchObject({ value: -1 });
    expect(untick.amounts).toEqual([
      { stat: "physique", amount: -1 },
      { stat: "mind", amount: -3 },
    ]);
  });

  it("HAB-007 AC8: a retried log_habit_event returns the original event", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic retry habit"));
    const args = { id: created.id, value: 1, externalId: "synthetic-mcp-retry" };
    const original = await ok("log_habit_event", args);
    expect(await ok("log_habit_event", args)).toEqual(original);

    const other = await ok("create_habit", syntheticHabit("Synthetic reused id habit"));
    expect(await tool("log_habit_event", { ...args, id: other.id })).toEqual({
      failed: true,
      text: 'Invalid input: {"externalId":["already used for another event"]}',
    });
  });

  it("a tick may be backfilled to a past datetime", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic backfill habit"));
    const past = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const event = await ok("log_habit_event", { id: created.id, value: 1, occurredAt: past });
    expect(new Date(event.occurredAt).toISOString()).toBe(past);
  });

  it("refusals return text Hermes can relay", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic refusal habit"));
    const archived = await ok("create_habit", syntheticHabit("Synthetic refusal archived"));
    await ok("archive_habit", { id: archived.id });

    const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
    expect(await tool("log_habit_event", { id: created.id, value: 1, occurredAt: future })).toMatchObject({
      failed: true,
      text: expect.stringContaining("occurredAt"),
    });
    expect(await tool("log_habit_event", { id: archived.id, value: 1 })).toEqual({
      failed: true,
      text: "This habit is archived, so it cannot be ticked.",
    });
    expect(await tool("log_habit_event", { id: 999_999_999, value: 1 })).toEqual({
      failed: true,
      text: "No habit has this id.",
    });
    expect(await tool("update_habit", { id: 999_999_999, name: "Synthetic missing" })).toEqual({
      failed: true,
      text: "No habit has this id.",
    });
    expect(await tool("archive_habit", { id: 999_999_999 })).toEqual({
      failed: true,
      text: "No habit has this id.",
    });
  });

  it("input is validated: bad values and unknown keys are refused", async () => {
    const created = await ok("create_habit", syntheticHabit("Synthetic validation habit"));
    for (const [name, args] of [
      ["log_habit_event", { id: created.id, value: 2 }],
      ["log_habit_event", { id: created.id, value: 1, note: "a note is not stored" }],
      ["log_habit_event", { id: created.id, value: 1, externalId: "" }],
      ["log_habit_event", { id: created.id, value: 1, occurredAt: "not a datetime" }],
      ["log_habit_event", { id: 0, value: 1 }],
      ["create_habit", syntheticHabit("Synthetic bad kind", { kind: "feast" })],
      ["create_habit", syntheticHabit("Synthetic bad stat", { xpEquation: [{ stat: "luck" }] })],
      ["update_habit", { id: created.id, sortPosition: "first" }],
      ["archive_habit", { id: "x" }],
      ["list_habits", { unexpected: true }],
    ] as const) {
      expect((await tool(name, args)).failed, name).toBe(true);
    }
  });

  it("name and weight limits: exactly at the limit passes, one over is refused", async () => {
    await ok("create_habit", syntheticHabit("S".repeat(80)));
    expect((await tool("create_habit", syntheticHabit("S".repeat(81)))).failed).toBe(true);

    await ok("create_habit", syntheticHabit("Synthetic weight at limit", { xpEquation: [{ stat: "social", weight: 100 }] }));
    const over = await tool("create_habit", syntheticHabit("Synthetic weight over", { xpEquation: [{ stat: "social", weight: 101 }] }));
    expect(over.failed).toBe(true);
  });

  it("an unexpected failure is logged without any habit value", async () => {
    const handlers = new Map<string, (input: object) => Promise<ToolResult>>();
    const server = { registerTool: (name: string, _: unknown, run: never) => handlers.set(name, run) };
    const DB = {
      prepare: () => {
        throw new Error("D1_ERROR: no such table: habits: SQLITE_ERROR near Synthetic Secret");
      },
    };
    registerHabitTools(server as never, { env: { DB } as never, props: {} as never });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await handlers.get("list_habits")!({});

    expect(result.content[0].text).toBe("The habits could not complete this. Try again.");
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).toContain("list_habits failed");
    expect(logged).toContain("no such table: habits");
    expect(logged).not.toContain("Secret");
    log.mockRestore();
  });
});
