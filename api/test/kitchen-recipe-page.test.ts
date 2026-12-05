import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { kitchenRecipePhotos } from "../src/schema/kitchen";
import { getRecipe } from "../src/services/kitchen";
import { accessHeaders } from "./helpers/access";

// Synthetic recipes and photo keys only (the repository is public).
const app = createApp();
const BASE = "/api/kitchen/recipes";
const db = createDb(env.DB);
let auth: Record<string, string>;
beforeAll(async () => {
  auth = await accessHeaders(env.OAUTH_KV);
});

const call = (method: string, path: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: auth,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );

const make = async (name: string) =>
  (await (await call("POST", BASE, { name, type: "main" })).json()) as { id: string };

const addPhoto = (recipeId: string, key: string, createdAt: number, archived = false) =>
  db.insert(kitchenRecipePhotos).values({
    recipeId,
    r2Key: `kitchen/${key}.jpg`,
    createdAt: new Date(createdAt),
    archivedAt: archived ? new Date(createdAt) : null,
  });

describe("#26 recipe page API", () => {
  it("KIT-014 AC2: GET returns the active photos only, newest first", async () => {
    const { id } = await make("Synthetic Photo Order");
    await addPhoto(id, "synthetic-old", 1_000);
    await addPhoto(id, "synthetic-new", 3_000);
    await addPhoto(id, "synthetic-middle", 2_000);
    await addPhoto(id, "synthetic-shelved", 4_000, true);

    const body = (await (await call("GET", `${BASE}/${id}`)).json()) as {
      photos: { id: string; r2Key: string; createdAt: string }[];
    };
    expect(body.photos.map((photo) => photo.r2Key)).toEqual([
      "kitchen/synthetic-new.jpg",
      "kitchen/synthetic-middle.jpg",
      "kitchen/synthetic-old.jpg",
    ]);
    for (const photo of body.photos) {
      expect(Object.keys(photo).sort()).toEqual(["createdAt", "id", "r2Key"]);
    }
  });

  it("KIT-014 AC2: a recipe with no photos returns an empty list", async () => {
    const { id } = await make("Synthetic Bare");
    expect(await (await call("GET", `${BASE}/${id}`)).json()).toMatchObject({ id, photos: [] });
  });

  // Checks the getRecipe service directly, not the MCP get_recipe tool (no MCP test here).
  it("KIT-014 AC2: the service getRecipe does not return photos", async () => {
    const { id } = await make("Synthetic Unphotographed");
    await addPhoto(id, "synthetic-hidden", 5_000);
    const recipe = await getRecipe(db, id);
    expect(recipe).not.toHaveProperty("photos");
    expect(recipe.id).toBe(id);
  });

  it("KIT-014 AC4: an archived recipe is still returned by id, marked archived", async () => {
    const { id } = await make("Synthetic Shelved Dish");
    await call("POST", `${BASE}/${id}/archive`);
    const res = await call("GET", `${BASE}/${id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, archivedAt: expect.any(String) });
  });

  it("KIT-014 AC4: an unknown id gets 404", async () => {
    const res = await call("GET", `${BASE}/synthetic-unknown-id`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "recipe not found" });
  });
});
