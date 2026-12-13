import { Hono } from "hono";
import type { AppEnv } from "./app";
import * as checkins from "./controllers/checkins";
import * as kitchen from "./controllers/kitchen";

/** The one router (ADR 0011): a group per module, mounted only if `modules.ts` lists it. */

export const checkinRoutes = new Hono<AppEnv>()
  .onError(checkins.checkinsError)
  .get("/api/checkins", ...checkins.list)
  .get("/api/checkins/:day", ...checkins.get);

/** The habits' HTTP routes come with #123; until then the group is empty, and the MCP tools serve Hermes. */
export const habitRoutes = new Hono<AppEnv>();

export const kitchenRoutes = new Hono<AppEnv>()
  .onError(kitchen.kitchenError)
  .get("/api/kitchen/recipes", ...kitchen.list)
  .post("/api/kitchen/recipes", ...kitchen.create)
  .get("/api/kitchen/recipes/:id", ...kitchen.get)
  .patch("/api/kitchen/recipes/:id", ...kitchen.update)
  .post("/api/kitchen/recipes/:id/archive", ...kitchen.archive)
  .post("/api/kitchen/recipes/:id/unarchive", ...kitchen.unarchive)
  .put("/uploads/:token", ...kitchen.upload)
  .get("/img/kitchen/:file", ...kitchen.image);
