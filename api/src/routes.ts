import { Hono } from "hono";
import type { AppEnv } from "./app";
import * as checkins from "./controllers/checkins";
import * as habits from "./controllers/habits";
import * as kitchen from "./controllers/kitchen";

/** The one router (ADR 0011): a group per module, mounted only if `modules.ts` lists it. */

export const checkinRoutes = new Hono<AppEnv>()
  .onError(checkins.checkinsError)
  .get("/api/checkins", ...checkins.list)
  .get("/api/checkins/:day", ...checkins.get);

export const habitRoutes = new Hono<AppEnv>()
  .onError(habits.habitsError)
  .get("/api/habits", ...habits.list)
  .post("/api/habits", ...habits.create)
  // Before `/api/habits/:id`, so that `today` is not read as an id.
  .get("/api/habits/today", ...habits.today)
  .get("/api/habits/summary", ...habits.summary)
  .put("/api/habits/order", ...habits.reorder)
  .get("/api/habits/:id", ...habits.get)
  .patch("/api/habits/:id", ...habits.update)
  .post("/api/habits/:id/archive", ...habits.archive)
  .post("/api/habits/:id/events", ...habits.logEvent)
  .get("/api/habits/:id/events", ...habits.listEvents);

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
