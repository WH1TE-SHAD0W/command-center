import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { ImageWidth } from "../enums/image-width";
import { recipeTagSchema } from "../enums/recipe-tag";
import { recipeTypeSchema } from "../enums/recipe-type";
import { kitchenRecipes } from "../schema/kitchen";

/**
 * Input validation for the kitchen, shared by the HTTP routes and the MCP tools. The limits are
 * the owner's (KIT-005 AC5). No field has a default, so the same fields can build a partial
 * update schema; the database supplies the defaults on create.
 */
export const RECIPE_LIMITS = {
  name: 200,
  variant: 100,
  servings: 100,
  sourceUrl: 2000,
  ingredients: 100,
  ingredientName: 200,
  unit: 30,
  note: 500,
  steps: 100,
  step: 2000,
  query: 100,
} as const;

const text = (max: number) => z.string().trim().max(max);

export const ingredientSchema = z.strictObject({
  name: text(RECIPE_LIMITS.ingredientName).min(1),
  amount: z.number().min(0).nullable().optional(),
  unit: text(RECIPE_LIMITS.unit).nullable().optional(),
  note: text(RECIPE_LIMITS.note).nullable().optional(),
});

const fields = createInsertSchema(kitchenRecipes, {
  name: text(RECIPE_LIMITS.name).min(1),
  variant: text(RECIPE_LIMITS.variant).optional(),
  type: recipeTypeSchema,
  servings: z.number().int().min(1).max(RECIPE_LIMITS.servings).nullable().optional(),
  tags: z.array(recipeTagSchema).max(50).optional(),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(RECIPE_LIMITS.sourceUrl)
    .nullable()
    .optional(),
  ingredients: z.array(ingredientSchema).max(RECIPE_LIMITS.ingredients).optional(),
  steps: z
    .array(text(RECIPE_LIMITS.step).min(1))
    .max(RECIPE_LIMITS.steps)
    .nullable()
    .optional(),
}).pick({
  name: true,
  variant: true,
  type: true,
  servings: true,
  tags: true,
  sourceUrl: true,
  ingredients: true,
  steps: true,
});

/** Unknown keys are refused, so a mistyped field is never silently dropped. */
export const createRecipeSchema = fields.strict();

/** A search query (KIT-008): it needs at least one letter or digit to search for. */
export const searchRecipesSchema = z.strictObject({
  q: text(RECIPE_LIMITS.query).regex(/[\p{L}\p{N}]/u, "query must contain a letter or a digit"),
});

/** Any subset of the create fields; absent fields keep their value (KIT-006). */
export const updateRecipeSchema = fields.partial().strict();

/** Unarchiving may carry a new variant label, to step around a duplicate (KIT-007). */
export const unarchiveRecipeSchema = z.strictObject({
  variant: text(RECIPE_LIMITS.variant).optional(),
});

export type CreateRecipeInput = z.input<typeof createRecipeSchema>;

/** `?w=` on an image (KIT-012): one of the fixed widths. */
export const photoQuerySchema = z.strictObject({
  w: z.enum(
    Object.values(ImageWidth)
      .filter((value) => typeof value === "number")
      .map(String),
    "the width must be 320, 640, 960 or 1280",
  ),
});

export const UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
export const UPLOAD_TTL_MS = 10 * 60 * 1000;

/** A key as an upload returns it (KIT-011). */
export const attachPhotoSchema = z.strictObject({
  key: z.string().regex(/^kitchen\/[0-9a-f-]{36}\.(jpg|png|webp)$/, "not an upload key"),
});
