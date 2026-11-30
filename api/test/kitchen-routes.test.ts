import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { accessHeaders } from "./helpers/access";

// Synthetic recipes only (the repository is public). Each test uses its own names.
const app = createApp();
const BASE = "/api/kitchen/recipes";
let auth: Record<string, string>;
beforeAll(async () => {
  auth = await accessHeaders(env.OAUTH_KV);
});

const call = (method: string, path: string, body?: unknown, headers = auth) =>
  app.request(
    path,
    {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    },
    env,
  );
const make = async (name: string) =>
  (await (await call("POST", BASE, { name, type: "main" })).json()) as { id: string };
const names = async (path: string) =>
  ((await (await call("GET", path)).json()) as { recipes: { name: string }[] }).recipes.map((r) => r.name);

describe("#21 kitchen HTTP routes", () => {
  it("KIT-009 AC1: creates, gets, updates, lists and searches", async () => {
    const res = await call("POST", BASE, { name: "Synthetic Halušky", type: "main" });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    expect(await (await call("GET", `${BASE}/${id}`)).json()).toMatchObject({ id, name: "Synthetic Halušky" });
    expect(await (await call("PATCH", `${BASE}/${id}`, { servings: 3 })).json()).toMatchObject({ servings: 3 });
    expect(await names(BASE)).toContain("Synthetic Halušky");
    expect(await names(`${BASE}?q=halusky`)).toEqual(["Synthetic Halušky"]);
  });

  it("KIT-009 AC1: archives and unarchives, and has no DELETE route", async () => {
    const { id } = await make("Synthetic Shelved");
    expect((await call("DELETE", `${BASE}/${id}`)).status).toBe(404);
    expect(await (await call("POST", `${BASE}/${id}/archive`)).json()).toMatchObject({ id });
    expect(await names(BASE)).not.toContain("Synthetic Shelved");
    const back = await call("POST", `${BASE}/${id}/unarchive`);
    expect(back.status).toBe(200);
    expect(await back.json()).toMatchObject({ archivedAt: null });
  });

  it("KIT-009 AC2: invalid input gets 400 with field errors", async () => {
    const { id } = await make("Synthetic Strict");
    for (const [method, path, body] of [
      ["POST", BASE, { name: "", type: "main" }],
      ["POST", BASE, "not json"],
      ["PATCH", `${BASE}/${id}`, { type: "feast" }],
      ["GET", `${BASE}?q=`, undefined],
      ["GET", `${BASE}?other=1`, undefined],
      ["POST", `${BASE}/${id}/unarchive`, { other: 1 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(400);
      expect(await res.json()).toHaveProperty("fields");
    }
  });

  it("KIT-009 AC2: a duplicate gets 409 with the existing id, an unknown id 404", async () => {
    const { id } = await make("Synthetic Once");
    const dup = await call("POST", BASE, { name: "synthetic once", type: "soup" });
    expect(dup.status).toBe(409);
    expect(await dup.json()).toMatchObject({ existing: { id } });
    for (const [method, path] of [
      ["GET", `${BASE}/missing`],
      ["PATCH", `${BASE}/missing`],
      ["POST", `${BASE}/missing/archive`],
      ["POST", `${BASE}/missing/unarchive`],
    ]) {
      expect((await call(method, path, method === "PATCH" ? {} : undefined)).status).toBe(404);
    }
  });

  it("KIT-009 AC3: every route answers 401 without an Access JWT", async () => {
    for (const [method, path] of [
      ["GET", BASE],
      ["POST", BASE],
      ["GET", `${BASE}/x`],
      ["PATCH", `${BASE}/x`],
      ["POST", `${BASE}/x/archive`],
      ["POST", `${BASE}/x/unarchive`],
    ]) {
      expect((await call(method, path, undefined, {})).status).toBe(401);
    }
  });
});
