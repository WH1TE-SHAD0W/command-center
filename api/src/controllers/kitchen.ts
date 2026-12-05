import type { Context } from "hono";
import { createFactory } from "hono/factory";
import type { AppEnv } from "../app";
import { createDb } from "../db";
import {
  archiveRecipe,
  createRecipe,
  DuplicateRecipeError,
  failureReason,
  getPhoto,
  getRecipeWithPhotos,
  listRecipes,
  RecipeNotFoundError,
  RecipeValidationError,
  searchRecipes,
  storeUpload,
  unarchiveRecipe,
  updateRecipe,
  UploadError,
} from "../services/kitchen";

/** The kitchen's HTTP usage (KIT-009): read the request, call the service, shape the response. */

const factory = createFactory<AppEnv>();
const db = (c: Context<AppEnv>) => createDb(c.env.DB);

/** The JSON body; `fallback` is used for an empty one, where a route allows that. */
async function body(c: Context<AppEnv>, fallback?: object): Promise<unknown> {
  const text = await c.req.text();
  if (!text && fallback) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    throw new RecipeValidationError({ input: ["the body must be JSON"] });
  }
}

/**
 * Turns the service's errors into status codes. Anything else is a 500, and only its type is
 * logged: a database error message carries the recipe's values.
 */
export function kitchenError(error: Error, c: Context<AppEnv>) {
  if (error instanceof RecipeValidationError) {
    return c.json({ error: "invalid input", fields: error.fields }, 400);
  }
  if (error instanceof DuplicateRecipeError) {
    return c.json({ error: "duplicate recipe", existing: error.existing }, 409);
  }
  if (error instanceof RecipeNotFoundError) return c.json({ error: "recipe not found" }, 404);
  if (error instanceof UploadError) return c.json({ error: error.message }, error.status);
  console.error(`kitchen request failed: ${failureReason(error)}`);
  return c.json({ error: "internal error" }, 500);
}

/** Every active recipe, or those matching `?q=` (KIT-008). */
export const list = factory.createHandlers(async (c) => {
  const query = c.req.query();
  const recipes = Object.keys(query).length
    ? await searchRecipes(db(c), query)
    : await listRecipes(db(c));
  return c.json({ recipes });
});

export const create = factory.createHandlers(async (c) =>
  c.json(await createRecipe(db(c), await body(c)), 201),
);

export const get = factory.createHandlers(async (c) =>
  c.json(await getRecipeWithPhotos(db(c), c.req.param("id")!)),
);

export const update = factory.createHandlers(async (c) =>
  c.json(await updateRecipe(db(c), c.req.param("id")!, await body(c))),
);

export const archive = factory.createHandlers(async (c) =>
  c.json(await archiveRecipe(db(c), c.req.param("id")!)),
);

export const unarchive = factory.createHandlers(async (c) =>
  c.json(await unarchiveRecipe(db(c), c.req.param("id")!, await body(c, {}))),
);

/**
 * `PUT /uploads/<token>` (KIT-011). No Access check: the one-time token is the authentication
 * (ADR 0007). The token is never logged.
 */
export const upload = factory.createHandlers(async (c) =>
  c.json(
    await storeUpload(db(c), c.env.FILES, c.req.param("token")!, {
      contentType: c.req.header("content-type"),
      contentLength: c.req.header("content-length"),
      body: c.req.raw.body,
    }),
    201,
  ),
);

/** `GET /img/kitchen/<file>?w=` (KIT-012). Behind the Access check like every other route. */
export const image = factory.createHandlers(async (c) => {
  const photo = await getPhoto(c.env.FILES, `kitchen/${c.req.param("file")}`, c.req.query());
  if (!photo) return c.json({ error: "photo not found" }, 404);
  return new Response(photo.object.body, {
    headers: {
      "Content-Type": photo.object.httpMetadata?.contentType ?? "application/octet-stream",
      // The original standing in for a missing copy must not stick in the browser.
      "Cache-Control": photo.resized ? "private, max-age=31536000, immutable" : "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
