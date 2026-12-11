import type { Context } from "hono";
import { createFactory, createMiddleware } from "hono/factory";
import type { AppEnv } from "../app";
import { createDb } from "../db";
import {
  CheckinNotFoundError,
  CheckinValidationError,
  getCheckinByDay,
  listCheckins,
} from "../services/checkins";

/** The check-ins' HTTP usage (CHK-006): read the request, call the service, shape the response. */

const factory = createFactory<AppEnv>();
const db = (c: Context<AppEnv>) => createDb(c.env.DB);

/**
 * CHK-006 AC3: only the owner's Access login passes. A Cloudflare Access service token has no
 * `email` claim, so it is refused here, after the Access JWT check has already passed.
 */
const ownerOnly = createMiddleware<AppEnv>(async (c, next) => {
  const claims = c.var.accessJwt;
  const isOwner =
    typeof claims.email === "string" && claims.email.length > 0 && !("common_name" in claims);
  if (!isOwner) return c.json({ error: "forbidden" }, 403);
  return next();
});

/** CHK-006 AC4: every response from these routes is private and never cached. */
const noStore = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
});

/**
 * Turns the service's errors into status codes. Anything else is a 500; only its type is logged,
 * never the check-in's values.
 */
export function checkinsError(error: Error, c: Context<AppEnv>) {
  if (error instanceof CheckinValidationError) {
    return c.json({ error: "invalid input", fields: error.fields }, 400);
  }
  if (error instanceof CheckinNotFoundError) return c.json({ error: "check-in not found" }, 404);
  console.error(`check-in request failed: ${error.name}`);
  return c.json({ error: "internal error" }, 500);
}

/** `GET /api/checkins?from=&to=`: the owner's check-ins in a range, newest first (CHK-006 AC1). */
export const list = factory.createHandlers(noStore, ownerOnly, async (c) => {
  const checkins = await listCheckins(db(c), {
    from: c.req.query("from"),
    to: c.req.query("to"),
  });
  return c.json({ checkins });
});

/** `GET /api/checkins/:day`: one check-in by its day (CHK-006 AC1, AC2). */
export const get = factory.createHandlers(noStore, ownerOnly, async (c) =>
  c.json(await getCheckinByDay(db(c), c.req.param("day")!)),
);
