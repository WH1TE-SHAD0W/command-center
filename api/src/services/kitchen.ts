import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db";
import { kitchenRecipes, type KitchenRecipe } from "../schema/kitchen";
import { createRecipeSchema, searchRecipesSchema } from "../validation/kitchen";

/** The kitchen's logic, and the only place that queries its tables (ADR 0011). */

/** Invalid input, as messages per field path (`ingredients.0.name`). The input is never echoed. */
export class RecipeValidationError extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super("invalid recipe input");
    this.name = "RecipeValidationError";
  }
}

/** An active recipe already has this name and variant (KIT-005). */
export class DuplicateRecipeError extends Error {
  constructor(readonly existing: { id: string; name: string }) {
    super("a recipe with this name and variant already exists");
    this.name = "DuplicateRecipeError";
  }
}

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || "input";
    (fields[path] ??= []).push(issue.message);
  }
  throw new RecipeValidationError(fields);
}

/** Folds a name or variant label for comparison: no case, no accents, single spaces. */
export function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function foldName(name: string): string {
  const folded = fold(name);
  if (!folded) throw new RecipeValidationError({ name: ["name must contain visible characters"] });
  return folded;
}

async function findActive(db: Db, nameNormalized: string, variant: string) {
  const [row] = await db
    .select({ id: kitchenRecipes.id, name: kitchenRecipes.name })
    .from(kitchenRecipes)
    .where(
      and(
        eq(kitchenRecipes.nameNormalized, nameNormalized),
        eq(kitchenRecipes.variant, variant),
        isNull(kitchenRecipes.archivedAt),
      ),
    )
    .limit(1);
  return row;
}

/**
 * Runs a write that would make `(nameNormalized, variant)` an active recipe, refusing a duplicate.
 * `ownId` is the recipe being written, which does not count against itself. The unique index
 * settles two writes racing past the first check.
 */
async function guardDuplicate<T>(
  db: Db,
  nameNormalized: string,
  variant: string,
  ownId: string | null,
  write: () => Promise<T>,
): Promise<T> {
  const refuse = async () => {
    const existing = await findActive(db, nameNormalized, variant);
    if (existing && existing.id !== ownId) throw new DuplicateRecipeError(existing);
  };
  await refuse();
  try {
    return await write();
  } catch (error) {
    await refuse();
    throw error;
  }
}

export async function createRecipe(db: Db, input: unknown): Promise<KitchenRecipe> {
  const data = parseInput(createRecipeSchema, input);
  const nameNormalized = foldName(data.name);
  const variant = fold(data.variant ?? "");

  return guardDuplicate(db, nameNormalized, variant, null, async () => {
    const [created] = await db
      .insert(kitchenRecipes)
      .values({ ...data, nameNormalized, variant, tags: [...new Set(data.tags ?? [])] })
      .returning();
    return created;
  });
}

/**
 * Active recipes matching every word of the query as the start of a word in the name, a tag or an
 * ingredient name, ignoring case and accents (KIT-008). Only letters and digits reach the FTS
 * expression, each quoted, and it is bound as a parameter. Raw SQL is for FTS5 only (ADR 0010).
 */
export async function searchRecipes(db: Db, input: unknown): Promise<KitchenRecipe[]> {
  const { q } = parseInput(searchRecipesSchema, input);
  const match = fold(q)
    .match(/[\p{L}\p{N}]+/gu)!
    .map((word) => `"${word}"*`)
    .join(" ");

  return db
    .select()
    .from(kitchenRecipes)
    .where(
      and(
        isNull(kitchenRecipes.archivedAt),
        sql`${kitchenRecipes.id} IN (SELECT recipe_id FROM kitchen_recipes_fts WHERE kitchen_recipes_fts MATCH ${match})`,
      ),
    )
    .orderBy(asc(kitchenRecipes.nameNormalized), asc(kitchenRecipes.variant));
}
