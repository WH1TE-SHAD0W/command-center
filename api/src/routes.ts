import { Hono } from "hono";
import type { AppEnv } from "./app";
import * as kitchen from "./controllers/kitchen";

/** The one router (ADR 0011): a group per module, mounted only if `modules.ts` lists it. */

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
