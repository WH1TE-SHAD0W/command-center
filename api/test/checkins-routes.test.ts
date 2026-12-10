import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { diary } from "../src/schema";
import { makeKey, seedJwks, signToken, TEST_TEAM_DOMAIN, type TestKey } from "./helpers/access";

// Synthetic check-ins only (the repository is public). Every test seeds its own days, in years
// no real day falls in, so no two tests share a record. Requirement IDs name the tests (CHK-006).
const app = createApp();
const BASE = "/api/checkins";

let key: TestKey;
let ownerHeaders: Record<string, string>;
let serviceHeaders: Record<string, string>;

beforeAll(async () => {
  key = await makeKey("kid-checkins-routes");
  await seedJwks(env.OAUTH_KV, TEST_TEAM_DOMAIN, [key.publicJwk]);
  ownerHeaders = { "Cf-Access-Jwt-Assertion": await signToken(key) };
  // A Cloudflare Access service token carries no `email` claim, only its client name.
  serviceHeaders = {
    "Cf-Access-Jwt-Assertion": await signToken(key, {
      claims: { email: undefined, common_name: "synthetic-service-token.access" },
    }),
  };
});

/** Stores one synthetic check-in for `day`; `label` keeps the external id unique to the test. */
async function seed(day: string, label: string, answers = [{ question: "Q?", answer: "A." }]) {
  await createDb(env.DB)
    .insert(diary)
    .values({
      externalId: `synthetic-${label}-${day}`,
      day,
      answers,
      submittedAt: new Date(`${day}T22:30:00Z`),
    });
}

const call = (method: string, path: string, headers: Record<string, string> = ownerHeaders) =>
  app.request(path, { method, headers }, env);

describe("CHK-006 the owner reads check-ins through read-only HTTP routes", () => {
  it("CHK-006 AC1: lists a range newest first and gets one check-in by its day", async () => {
    await seed("2032-05-01", "list", [{ question: "Synthetic question?", answer: "First." }]);
    await seed("2032-05-02", "list", [{ question: "Synthetic question?", answer: "Second." }]);
    await seed("2032-05-03", "list", []);

    const res = await call("GET", `${BASE}?from=2032-05-01&to=2032-05-03`);
    expect(res.status).toBe(200);
    const { checkins } = (await res.json()) as {
      checkins: { day: string; answers: unknown[] }[];
    };
    expect(checkins.map((c) => c.day)).toEqual(["2032-05-03", "2032-05-02", "2032-05-01"]);
    expect(checkins[2]!.answers).toEqual([{ question: "Synthetic question?", answer: "First." }]);

    const one = await call("GET", `${BASE}/2032-05-02`);
    expect(one.status).toBe(200);
    expect(await one.json()).toMatchObject({
      day: "2032-05-02",
      answers: [{ question: "Synthetic question?", answer: "Second." }],
    });
  });

  it("CHK-006 AC1: has no create, update or delete route", async () => {
    await seed("2032-06-01", "no-write");
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect((await call(method, BASE)).status, `${method} ${BASE}`).toBe(404);
      expect((await call(method, `${BASE}/2032-06-01`)).status, `${method} day`).toBe(404);
    }
  });

  it("CHK-006 AC2: a malformed day or range gets 400 with field errors", async () => {
    const bad = [
      `${BASE}?from=2032-05-01`,
      `${BASE}?to=2032-05-03`,
      `${BASE}?from=2032-5-1&to=2032-05-03`,
      `${BASE}?from=2032-02-30&to=2032-03-01`,
      `${BASE}?from=2032-05-03&to=2032-05-01`,
      `${BASE}?from=2033-01-01&to=2034-01-02`,
      `${BASE}?from=yesterday&to=2032-05-03`,
    ];
    for (const path of bad) {
      const res = await call("GET", path);
      expect(res.status, path).toBe(400);
      expect(await res.json()).toHaveProperty("fields");
    }
    for (const day of ["2032-13-01", "2031-02-29", "2032-6-1", "not-a-day"]) {
      const res = await call("GET", `${BASE}/${day}`);
      expect(res.status, day).toBe(400);
      expect(await res.json()).toHaveProperty("fields");
    }
  });

  it("CHK-006 AC2: a range of exactly 366 days is allowed; a day without a check-in gets 404", async () => {
    // 2033-01-01 to 2034-01-01 is 366 days with both ends included: the limit itself.
    const allowed = await call("GET", `${BASE}?from=2033-01-01&to=2034-01-01`);
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ checkins: [] });

    const missing = await call("GET", `${BASE}/2032-07-14`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "check-in not found" });
  });

  it("CHK-006 AC3: a request without an Access JWT gets 401", async () => {
    await seed("2032-08-01", "no-jwt");
    expect((await call("GET", `${BASE}?from=2032-08-01&to=2032-08-01`, {})).status).toBe(401);
    expect((await call("GET", `${BASE}/2032-08-01`, {})).status).toBe(401);
  });

  it("CHK-006 AC3: a service token is refused with 403, the owner's login is accepted", async () => {
    await seed("2032-09-01", "owner-service");
    const list = `${BASE}?from=2032-09-01&to=2032-09-01`;
    expect((await call("GET", list, serviceHeaders)).status).toBe(403);
    expect((await call("GET", `${BASE}/2032-09-01`, serviceHeaders)).status).toBe(403);
    expect((await call("GET", list)).status).toBe(200);
  });

  it("CHK-006 AC4: responses carry Cache-Control: private, no-store", async () => {
    await seed("2032-10-01", "cache");
    const responses = [
      await call("GET", `${BASE}?from=2032-10-01&to=2032-10-01`),
      await call("GET", `${BASE}/2032-10-01`),
      await call("GET", `${BASE}/2032-10-02`),
      await call("GET", `${BASE}?from=2032-10-03&to=2032-10-01`),
      await call("GET", `${BASE}/2032-10-01`, serviceHeaders),
    ];
    for (const res of responses) {
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    }
  });
});
