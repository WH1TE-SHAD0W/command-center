import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { makeKey, seedJwks, signToken, TEST_TEAM_DOMAIN, type TestKey } from "./helpers/access";

// Synthetic habits only (the repository is public). Every habit has a name of its own, and every
// event is dated in 2025, a year no real entry is in. Requirement IDs name the tests (HAB-014).
const app = createApp();
const BASE = "/api/habits";

let key: TestKey;
let headers: Record<string, string>;

beforeAll(async () => {
  key = await makeKey("kid-habits-routes");
  await seedJwks(env.OAUTH_KV, TEST_TEAM_DOMAIN, [key.publicJwk]);
  headers = { "Cf-Access-Jwt-Assertion": await signToken(key) };
});

type Json = Record<string, unknown>;

async function call(method: string, path: string, body?: unknown, withAccess = true) {
  const init: RequestInit = {
    method,
    headers: {
      ...(withAccess ? headers : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  };
  return app.request(path, init, env);
}

/** Creates a synthetic yes/no habit with a name of the test's own; returns the habit. */
async function makeHabit(name: string, extra: Json = {}): Promise<Json> {
  const res = await call("POST", BASE, {
    name,
    kind: "yes_no",
    schedule: "every_day",
    xpEquation: [{ stat: "mind" }],
    ...extra,
  });
  expect(res.status, `create ${name}`).toBe(201);
  return (await res.json()) as Json;
}

describe("HAB-014 the habits module has RESTful HTTP routes for the browser", () => {
  it("HAB-014 AC1: create, list, get, update, archive, today, reorder and events are served", async () => {
    const habit = await makeHabit("Synthetic route habit", {
      kind: "counted",
      kindConfig: { target: 3, unit: "glasses" },
      xpEquation: [{ stat: "physique" }, { stat: "mind", weight: 2 }],
    });
    const id = habit.id as number;
    expect(habit.archivedAt).toBeNull();

    const list = await call("GET", BASE);
    expect(list.status).toBe(200);
    const { habits } = (await list.json()) as { habits: Json[] };
    expect(habits.map((h) => h.id)).toContain(id);

    const one = await call("GET", `${BASE}/${id}`);
    expect(one.status).toBe(200);
    expect(await one.json()).toMatchObject({ id, name: "Synthetic route habit" });

    const patched = await call("PATCH", `${BASE}/${id}`, { description: "Synthetic note" });
    expect(patched.status).toBe(200);
    expect(await patched.json()).toMatchObject({ id, description: "Synthetic note" });

    const today = await call("GET", `${BASE}/today`);
    expect(today.status).toBe(200);
    const todayBody = (await today.json()) as { day: string; habits: Json[] };
    expect(todayBody.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(todayBody.habits.map((h) => h.id)).toContain(id);

    const logged = await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-03-10T12:00:00Z" });
    expect(logged.status).toBe(201);

    const events = await call("GET", `${BASE}/${id}/events?from=2025-03-10&to=2025-03-10`);
    expect(events.status).toBe(200);
    expect(((await events.json()) as { events: unknown[] }).events).toHaveLength(1);

    const archived = await call("POST", `${BASE}/${id}/archive`);
    expect(archived.status).toBe(200);
    const archivedBody = (await archived.json()) as Json;
    expect(archivedBody).toMatchObject({ id });
    expect(archivedBody.archivedAt).not.toBeNull();
  });

  it("HAB-014 AC1: there is no DELETE route", async () => {
    const habit = await makeHabit("Synthetic no-delete habit");
    const id = habit.id as number;
    for (const path of [BASE, `${BASE}/${id}`, `${BASE}/${id}/events`, `${BASE}/${id}/archive`]) {
      expect((await call("DELETE", path)).status, `DELETE ${path}`).toBe(404);
    }
  });

  it("HAB-014 AC1: the order route sets the manual order of the active habits", async () => {
    const first = await makeHabit("Synthetic order first");
    const second = await makeHabit("Synthetic order second");
    const current = (await (await call("GET", BASE)).json()) as { habits: Json[] };
    // Every active habit, reversed: the new order is the old one turned around.
    const reversed = current.habits.map((h) => h.id as number).reverse();

    const res = await call("PUT", `${BASE}/order`, { ids: reversed });
    expect(res.status).toBe(200);
    const { habits } = (await res.json()) as { habits: Json[] };
    expect(habits.map((h) => h.id)).toEqual(reversed);
    expect(habits.map((h) => h.id)).toEqual(expect.arrayContaining([first.id, second.id]));
  });

  it("HAB-014 AC1: a habit's events are read oldest first, and the events of other days are left out", async () => {
    const habit = await makeHabit("Synthetic range habit");
    const id = habit.id as number;
    // The 01:30 tick belongs to the owner's day of 2025-03-10 (03:00 cutoff, HAB-008).
    await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-03-11T12:00:00Z" });
    await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-03-10T12:00:00Z" });
    await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-03-11T01:30:00Z" });

    const res = await call("GET", `${BASE}/${id}/events?from=2025-03-10&to=2025-03-10`);
    const { events } = (await res.json()) as { events: { occurredAt: string; value: number }[] };
    expect(events.map((e) => e.occurredAt)).toEqual([
      "2025-03-10T12:00:00.000Z",
      "2025-03-11T01:30:00.000Z",
    ]);
  });

  it("HAB-007 AC8: a retried tick over HTTP returns the original event and stores one", async () => {
    const id = (await makeHabit("Synthetic retry route")).id as number;
    const tick = { value: 1, occurredAt: "2025-03-20T12:00:00Z", externalId: "synthetic-route-retry" };
    const original = await (await call("POST", `${BASE}/${id}/events`, tick)).json();
    const retry = await call("POST", `${BASE}/${id}/events`, tick);
    expect(retry.status).toBe(201);
    expect(await retry.json()).toEqual(original);

    const res = await call("GET", `${BASE}/${id}/events?from=2025-03-20&to=2025-03-20`);
    expect(((await res.json()) as { events: unknown[] }).events).toHaveLength(1);
  });

  it("HAB-014 AC3: a tick of an archived habit is refused with 409, and its events and habit stay readable", async () => {
    const habit = await makeHabit("Synthetic archived habit");
    const id = habit.id as number;
    await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-04-01T12:00:00Z" });
    await call("POST", `${BASE}/${id}/archive`);

    const refused = await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2025-04-02T12:00:00Z" });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: "habit is archived" });

    const one = await call("GET", `${BASE}/${id}`);
    expect(one.status).toBe(200);
    expect((await one.json() as Json).archivedAt).not.toBeNull();

    const events = await call("GET", `${BASE}/${id}/events?from=2025-04-01&to=2025-04-01`);
    expect(((await events.json()) as { events: unknown[] }).events).toHaveLength(1);

    const list = (await (await call("GET", BASE)).json()) as { habits: Json[] };
    expect(list.habits.map((h) => h.id)).not.toContain(id);
  });

  it("HAB-014 AC2: an events range longer than 366 days gets 400, and 366 days is allowed", async () => {
    const habit = await makeHabit("Synthetic range limit habit");
    const id = habit.id as number;

    const longest = await call("GET", `${BASE}/${id}/events?from=2025-01-01&to=2026-01-01`);
    expect(longest.status).toBe(200);

    const tooLong = await call("GET", `${BASE}/${id}/events?from=2025-01-01&to=2026-01-02`);
    expect(tooLong.status).toBe(400);
    expect(await tooLong.json()).toHaveProperty("fields");
  });

  it("HAB-014 AC3: invalid input gets 400 with field errors", async () => {
    const created = await makeHabit("Synthetic invalid input habit");
    const id = created.id as number;

    const bodies = [
      { name: "Synthetic missing kind", schedule: "every_day", xpEquation: [{ stat: "mind" }] },
      { name: "", kind: "yes_no", schedule: "every_day", xpEquation: [{ stat: "mind" }] },
    ];
    for (const body of bodies) {
      const res = await call("POST", BASE, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toHaveProperty("fields");
    }

    const notJson = await call("POST", BASE, "not json");
    expect(notJson.status).toBe(400);

    const badId = await call("GET", `${BASE}/not-a-number`);
    expect(badId.status).toBe(400);
    expect(await badId.json()).toHaveProperty("fields");

    const badValue = await call("POST", `${BASE}/${id}/events`, { value: 5 });
    expect(badValue.status).toBe(400);

    const futureTick = await call("POST", `${BASE}/${id}/events`, { value: 1, occurredAt: "2999-01-01T12:00:00Z" });
    expect(futureTick.status).toBe(400);

    for (const query of ["from=2025-03-10&to=2025-03-09", "from=2025-02-30&to=2025-03-01", "from=2025-03-10"]) {
      const res = await call("GET", `${BASE}/${id}/events?${query}`);
      expect(res.status, query).toBe(400);
      expect(await res.json()).toHaveProperty("fields");
    }

    const badOrder = await call("PUT", `${BASE}/order`, { ids: [id, id] });
    expect(badOrder.status).toBe(400);
  });

  it("HAB-014 AC3: an unknown id gets 404 on every route that names one", async () => {
    const unknown = 999999;
    const calls: [string, string, unknown?][] = [
      ["GET", `${BASE}/${unknown}`],
      ["PATCH", `${BASE}/${unknown}`, { name: "Synthetic unknown" }],
      ["POST", `${BASE}/${unknown}/archive`],
      ["POST", `${BASE}/${unknown}/events`, { value: 1 }],
      ["GET", `${BASE}/${unknown}/events?from=2025-03-10&to=2025-03-10`],
    ];
    for (const [method, path, body] of calls) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(await res.json()).toEqual({ error: "habit not found" });
    }
  });

  it("HAB-014 AC4: every route is behind the Access check, so a request without it gets 401", async () => {
    const habit = await makeHabit("Synthetic access habit");
    const id = habit.id as number;
    const calls: [string, string, unknown?][] = [
      ["GET", BASE],
      ["POST", BASE, { name: "Synthetic no access", kind: "yes_no", schedule: "every_day", xpEquation: [{ stat: "mind" }] }],
      ["GET", `${BASE}/today`],
      ["PUT", `${BASE}/order`, { ids: [] }],
      ["GET", `${BASE}/${id}`],
      ["PATCH", `${BASE}/${id}`, { name: "Synthetic no access" }],
      ["POST", `${BASE}/${id}/archive`],
      ["POST", `${BASE}/${id}/events`, { value: 1 }],
      ["GET", `${BASE}/${id}/events?from=2025-03-10&to=2025-03-10`],
    ];
    for (const [method, path, body] of calls) {
      const res = await call(method, path, body, false);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });
});
