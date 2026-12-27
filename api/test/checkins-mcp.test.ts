import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createWorker, type AppEnv } from "../src/app";
import { createDb } from "../src/db";
import { createAppEvents } from "../src/event-bus";
import { registerCheckinTools } from "../src/mcp/checkins";
import { modules, type Module } from "../src/modules";
import { diary } from "../src/schema/checkins";
import { CHECKIN_LIMITS } from "../src/validation/checkins";
import { connect, mcp, rpcResult } from "./helpers/oauth";

// The check-in MCP tools, called over /mcp with the real module list. Synthetic questions and answers
// only (the repository is public). There is one check-in per day, so every test uses days of its own,
// all in the past: the tools run on the real clock.

const db = createDb(env.DB);

/** Listens to checkin.submitted next to the real modules, through the app's own bus. */
const submitted = vi.fn();
const listener: Module = {
  name: "synthetic-listener",
  routes: new Hono<AppEnv>(),
  listeners: [{ event: "checkin.submitted", handle: submitted }],
};
const worker = createWorker([...modules, listener]);
let token: string;

/** Stands for the owner's words. It must never appear in a response or a log. */
const MARKER = "SYNTHETIC-ANSWER-MARKER";

type ToolResult = { content: { type: string; text: string }[]; isError?: boolean };

async function tool(name: string, args: object) {
  const res = await mcp(worker, "tools/call", { name, arguments: args }, token);
  const raw = await res.clone().text();
  const { result, error } = await rpcResult<ToolResult>(res);
  const text = result?.content[0]?.text ?? JSON.stringify(error);
  // The whole response is checked, not only its text: no call in this file may return an answer.
  expect(raw).not.toContain(MARKER);
  return { failed: Boolean(error ?? result?.isError), text };
}

const ok = async (name: string, args: object) => {
  const { failed, text } = await tool(name, args);
  expect(failed, text).toBe(false);
  return JSON.parse(text);
};

const answers = (...texts: string[]) =>
  texts.map((answer, i) => ({ question: `Synthetic question ${i + 1}?`, answer }));

const checkin = (label: string, day: string, extra: object = {}) => ({
  externalId: `synthetic-mcp-${label}`,
  day,
  answers: answers(`${MARKER} first`, `${MARKER} second`),
  ...extra,
});

const stored = (id: number) => db.query.diary.findFirst({ where: eq(diary.id, id) });
const storedForDay = (day: string) => db.query.diary.findMany({ where: eq(diary.day, day) });

/** Collects everything written to the console, on every level. */
function captureLogs() {
  const logged: unknown[][] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args));
  }
  return logged;
}

describe("CHK-005 #71 check-in MCP tools", () => {
  beforeAll(async () => {
    token = (await connect(worker)).access_token;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    submitted.mockClear();
  });

  it("CHK-005 AC1: submit_checkin stores the check-in, and update_checkin replaces its whole answer list", async () => {
    const data = checkin("ac1", "2020-01-01");
    const { id } = await ok("submit_checkin", data);
    expect(await stored(id)).toMatchObject({
      externalId: data.externalId,
      day: "2020-01-01",
      answers: data.answers,
    });

    const replacement = answers(`${MARKER} corrected`);
    await ok("update_checkin", { id, answers: replacement });
    expect((await stored(id))?.answers).toEqual(replacement);
  });

  it("CHK-005 AC1: a submit without a day is stored for the owner's current day", async () => {
    const { externalId, answers: list } = checkin("ac1-today", "unused");
    const ack = await ok("submit_checkin", { externalId, answers: list });
    expect(ack).toEqual({ id: expect.any(Number), day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), duplicate: false });
    expect(await storedForDay(ack.day)).toHaveLength(1);
  });

  it("CHK-005 AC1: a submit through the tool emits checkin.submitted on the app's bus, without the answers", async () => {
    const { id } = await ok("submit_checkin", checkin("ac1-event", "2020-01-02"));
    expect(submitted).toHaveBeenCalledExactlyOnceWith({
      checkin_id: id,
      day: "2020-01-02",
      submitted_at: expect.any(String),
    });
  });

  it("CHK-005 AC1: both tools accept 20 answers of 2000 characters and refuse one more of either", async () => {
    const full = Array.from({ length: CHECKIN_LIMITS.answers }, () => ({
      question: "q".repeat(CHECKIN_LIMITS.text),
      answer: "a".repeat(CHECKIN_LIMITS.text),
    }));
    const tooMany = [...full, { question: "Synthetic question?", answer: "a" }];
    const longAnswer = [{ question: "Synthetic question?", answer: "a".repeat(CHECKIN_LIMITS.text + 1) }];
    const longQuestion = [{ question: "q".repeat(CHECKIN_LIMITS.text + 1), answer: "a" }];

    const { id } = await ok("submit_checkin", checkin("ac1-limits", "2020-01-03", { answers: full }));
    await ok("update_checkin", { id, answers: full });

    for (const refused of [tooMany, longAnswer, longQuestion, []]) {
      const submit = await tool("submit_checkin", checkin("ac1-over", "2020-01-04", { answers: refused }));
      expect(submit).toMatchObject({ failed: true, text: expect.stringContaining("answers") });
      const update = await tool("update_checkin", { id, answers: refused });
      expect(update).toMatchObject({ failed: true, text: expect.stringContaining("answers") });
    }
    expect(await storedForDay("2020-01-04")).toEqual([]);
    expect((await stored(id))?.answers).toEqual(full);
  });

  it("CHK-005 AC1: there is no HTTP route that updates a check-in", () => {
    const routes = modules.find((m) => m.name === "checkins")!.routes.routes;
    expect([...new Set(routes.map((r) => r.method))]).toEqual(["GET"]);
  });

  it("CHK-005 AC2: a submit, a retry and an update return only the id, the day and the duplicate flag", async () => {
    const data = checkin("ac2", "2020-01-05");
    const first = await ok("submit_checkin", data);
    expect(first).toEqual({ id: expect.any(Number), day: "2020-01-05", duplicate: false });
    expect(await ok("submit_checkin", data)).toEqual({ ...first, duplicate: true });
    expect(await ok("update_checkin", { id: first.id, answers: data.answers })).toEqual(first);
  });

  it("CHK-005 AC3: the module's only tools are submit_checkin and update_checkin", async () => {
    const own = createWorker(modules.filter((m) => m.name === "checkins"));
    const { access_token } = await connect(own);
    const { result } = await rpcResult<{ tools: { name: string }[] }>(
      await mcp(own, "tools/list", {}, access_token),
    );
    expect(result!.tools.map((t) => t.name).sort()).toEqual(["submit_checkin", "update_checkin"]);
  });

  it("CHK-005 AC4: a second check-in for the same day is refused with text naming the day", async () => {
    const first = await ok("submit_checkin", checkin("ac4-first", "2020-01-06"));
    expect(await tool("submit_checkin", checkin("ac4-second", "2020-01-06"))).toEqual({
      failed: true,
      text:
        `A check-in for 2020-01-06 is already submitted (id ${first.id}). ` +
        "Use update_checkin with this id to change it.",
    });
    expect(await storedForDay("2020-01-06")).toHaveLength(1);
  });

  it("CHK-005 AC5: updating an unknown check-in returns text Hermes can relay", async () => {
    expect(await tool("update_checkin", { id: 999_999_999, answers: answers(MARKER) })).toEqual({
      failed: true,
      text: "No check-in has this id.",
    });
  });

  it("CHK-005 AC5: invalid input is refused with the field at fault, and changes nothing", async () => {
    const data = checkin("ac5", "2020-01-07");
    const { id } = await ok("submit_checkin", data);
    const other = checkin("ac5-refused", "2020-01-08");
    for (const [name, args, field] of [
      ["submit_checkin", { ...other, externalId: "  " }, "externalId"],
      ["submit_checkin", { ...other, answers: [{ question: "  ", answer: MARKER }] }, "answers.0.question"],
      ["submit_checkin", { ...other, answers: [{ question: "Synthetic question?" }] }, "answers.0.answer"],
      ["submit_checkin", { ...other, day: "2020-02-30" }, "day"],
      ["submit_checkin", { ...other, day: "2999-01-01" }, "day"],
      ["update_checkin", { id: 0, answers: data.answers }, "id"],
      ["update_checkin", { id: String(id), answers: data.answers }, "id"],
      ["update_checkin", { id }, "answers"],
    ] as const) {
      const refused = await tool(name, args);
      expect(refused.failed, field).toBe(true);
      expect(refused.text).toContain(field);
    }
    // The day, the submission time and habit ticks are not part of an update or a submit.
    for (const extra of [{ day: "2020-01-09" }, { submittedAt: "2020-01-09T21:30:00Z" }]) {
      expect((await tool("update_checkin", { id, answers: data.answers, ...extra })).failed).toBe(true);
    }
    expect((await tool("submit_checkin", { ...other, ticks: [{ habit: 1 }] })).failed).toBe(true);
    expect(await storedForDay("2020-01-08")).toEqual([]);
    expect(await stored(id)).toMatchObject({ day: "2020-01-07", answers: data.answers });
  });

  it("CHK-005 AC5: a refusal never repeats answer text sent as a field name", async () => {
    const { id } = await ok("submit_checkin", checkin("ac5-keys", "2020-01-10"));
    const asKeys = [{ [`${MARKER} question`]: MARKER }];
    // tool() itself fails the test when the marker comes back.
    expect((await tool("submit_checkin", checkin("ac5-keys-2", "2020-01-11", { answers: asKeys }))).failed).toBe(true);
    expect((await tool("submit_checkin", checkin("ac5-keys-3", "2020-01-11", { [MARKER]: "x" }))).failed).toBe(true);
    expect((await tool("update_checkin", { id, answers: asKeys })).failed).toBe(true);
    expect((await tool("update_checkin", { id, answers: answers("a"), [MARKER]: "x" })).failed).toBe(true);
  });

  it("CHK-005 AC6: an update finds the check-in by id, keeps everything but the answers, and emits nothing", async () => {
    const { id } = await ok("submit_checkin", checkin("ac6", "2020-01-12"));
    const neighbour = await ok("submit_checkin", checkin("ac6-other", "2020-01-13"));
    // A submission time far from now, so an update that touched it could not go unnoticed.
    await db.update(diary).set({ submittedAt: new Date("2020-01-12T23:30:00Z") }).where(eq(diary.id, id));
    const before = await stored(id);
    const neighbourBefore = await stored(neighbour.id);
    submitted.mockClear();

    const replacement = answers(`${MARKER} corrected`);
    await ok("update_checkin", { id, answers: replacement });

    expect(await stored(id)).toEqual({ ...before, answers: replacement });
    expect(await stored(neighbour.id)).toEqual(neighbourBefore);
    expect(submitted).not.toHaveBeenCalled();
  });

  it("CHK-005 AC2: a database failure returns and logs nothing of the answers", async () => {
    const handlers = new Map<string, (input: object) => Promise<ToolResult>>();
    const server = { registerTool: (name: string, _: unknown, run: never) => handlers.set(name, run) };
    // The real D1 for reads; a write fails with a message carrying its parameters, as a driver's can.
    const DB = {
      prepare: (sql: string) =>
        /^(insert|update)/i.test(sql)
          ? {
              bind: (...params: unknown[]) => {
                throw new Error(`D1_ERROR: synthetic failure: SQLITE_ERROR params: ${JSON.stringify(params)}`);
              },
            }
          : env.DB.prepare(sql),
    };
    registerCheckinTools(server as never, {
      env: { DB } as never,
      props: {} as never,
      events: createAppEvents([]),
    });
    const logged = captureLogs();

    for (const [name, args] of [
      ["submit_checkin", checkin("ac2-failure", "2020-01-14")],
      ["update_checkin", { id: 1, answers: answers(MARKER) }],
    ] as const) {
      const result = await handlers.get(name)!(args);
      expect(result).toEqual({
        content: [{ type: "text", text: "The check-in could not be stored. Try again." }],
        isError: true,
      });
      expect(JSON.stringify(logged)).toContain(`${name} failed`);
    }
    expect(JSON.stringify(logged)).not.toContain(MARKER);
    expect(await storedForDay("2020-01-14")).toEqual([]);
  });

  it("CHK-005 AC2: ordinary calls log none of the answers", async () => {
    const logged = captureLogs();
    const { id } = await ok("submit_checkin", checkin("ac2-logs", "2020-01-15"));
    await tool("submit_checkin", checkin("ac2-logs-2", "2020-01-15"));
    await tool("submit_checkin", checkin("ac2-logs-3", "2020-01-16", { answers: [{ question: "", answer: MARKER }] }));
    await ok("update_checkin", { id, answers: answers(MARKER) });
    expect(JSON.stringify(logged)).not.toContain(MARKER);
  });
});
