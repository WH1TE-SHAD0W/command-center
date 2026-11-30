import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { RecipeType } from "../src/enums/recipe-type";
import { kitchenRecipes } from "../src/schema";
import { createRecipe, DuplicateRecipeError, RecipeValidationError } from "../src/services/kitchen";

// Synthetic recipes only (the repository is public). Each test uses its own names.
const db = createDb(env.DB);
const recipe = (name: string, extra: object = {}) => ({ name, type: RecipeType.Main, ...extra });

async function failure(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a refusal");
}

async function fieldsOf(input: unknown): Promise<string[]> {
  const error = await failure(createRecipe(db, input));
  expect(error).toBeInstanceOf(RecipeValidationError);
  return Object.keys((error as RecipeValidationError).fields);
}

describe("#18 create recipes with a duplicate check", () => {
  it("KIT-005 AC1: stores a validated recipe", async () => {
    const created = await createRecipe(db, {
      name: "  Synthetic Stew  ",
      type: "soup",
      servings: 4,
      tags: ["slovak", "slovak", "meat"],
      sourceUrl: "https://recipes.example.test/stew",
      ingredients: [{ name: "test water", amount: 1, unit: "l" }],
      steps: ["Boil the test water."],
    });
    const [stored] = await db.select().from(kitchenRecipes).where(eq(kitchenRecipes.id, created.id));
    expect(stored).toEqual(created);
    expect(stored).toMatchObject({
      name: "Synthetic Stew",
      nameNormalized: "synthetic stew",
      variant: "",
      tags: ["slovak", "meat"],
    });
  });

  it("KIT-005 AC2: refuses the same name ignoring case and accents, naming the existing recipe", async () => {
    const first = await createRecipe(db, recipe("Synthetic bryndzove halusky"));
    const error = await failure(createRecipe(db, recipe("SYNTHETIC  Bryndzové halušky")));
    expect(error).toBeInstanceOf(DuplicateRecipeError);
    expect((error as DuplicateRecipeError).existing).toEqual({ id: first.id, name: first.name });
  });

  it("KIT-005 AC2: two racing creates leave one recipe and one duplicate error", async () => {
    const results = await Promise.allSettled([
      createRecipe(db, recipe("Synthetic Race")),
      createRecipe(db, recipe("Synthetic Race")),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(DuplicateRecipeError);
  });

  it("KIT-005 AC3: an archived recipe does not block the same name", async () => {
    const first = await createRecipe(db, recipe("Synthetic Archived Pie"));
    await db.update(kitchenRecipes).set({ archivedAt: new Date() }).where(eq(kitchenRecipes.id, first.id));
    const second = await createRecipe(db, recipe("Synthetic Archived Pie"));
    expect(second.id).not.toBe(first.id);
  });

  it("KIT-005 AC4: unknown type or tag, empty name and malformed ingredients are field errors", async () => {
    expect(await fieldsOf({ name: "Synthetic A", type: "feast" })).toEqual(["type"]);
    expect(await fieldsOf(recipe("Synthetic B", { tags: ["spicy"] }))).toEqual(["tags.0"]);
    expect(await fieldsOf(recipe("   "))).toEqual(["name"]);
    expect(await fieldsOf(recipe("́"))).toEqual(["name"]);
    expect(await fieldsOf(recipe("Synthetic C", { ingredients: [{ amount: 1 }] }))).toEqual(["ingredients.0.name"]);
    expect(await fieldsOf(recipe("Synthetic D", { archivedAt: 1 }))).toEqual(["input"]);
  });

  it("KIT-005 AC5: accepts input exactly at the limits", async () => {
    const created = await createRecipe(
      db,
      recipe("n".repeat(200), {
        variant: "v".repeat(100),
        servings: 100,
        ingredients: Array.from({ length: 100 }, () => ({
          name: "i".repeat(200),
          amount: 0,
          unit: "u".repeat(30),
          note: "x".repeat(500),
        })),
        steps: Array.from({ length: 100 }, () => "s".repeat(2000)),
      }),
    );
    expect(created.steps).toHaveLength(100);
  });

  it("KIT-005 AC5: refuses input one over each limit", async () => {
    const over: [string, object][] = [
      ["name", { name: "n".repeat(201) }],
      ["variant", { variant: "v".repeat(101) }],
      ["servings", { servings: 101 }],
      ["servings", { servings: 0 }],
      ["servings", { servings: 1.5 }],
      ["sourceUrl", { sourceUrl: `https://example.test/${"a".repeat(2000)}` }],
      ["sourceUrl", { sourceUrl: "javascript:alert(1)" }],
      ["ingredients", { ingredients: Array.from({ length: 101 }, () => ({ name: "i" })) }],
      ["ingredients.0.name", { ingredients: [{ name: "i".repeat(201) }] }],
      ["ingredients.0.unit", { ingredients: [{ name: "i", unit: "u".repeat(31) }] }],
      ["ingredients.0.note", { ingredients: [{ name: "i", note: "x".repeat(501) }] }],
      ["ingredients.0.amount", { ingredients: [{ name: "i", amount: -1 }] }],
      ["steps", { steps: Array.from({ length: 101 }, () => "s") }],
      ["steps.0", { steps: ["s".repeat(2001)] }],
    ];
    for (const [field, extra] of over) {
      expect(await fieldsOf({ ...recipe("Synthetic Over"), ...extra })).toEqual([field]);
    }
  });

  it("KIT-005 AC2: letters of other scripts stay distinct (kana voicing marks)", async () => {
    await createRecipe(db, recipe("かき"));
    expect((await createRecipe(db, recipe("がき"))).nameNormalized).toBe("がき");
  });

  it("KIT-005 AC6: variant labels ignore case and accents and are stored folded", async () => {
    await createRecipe(db, recipe("Synthetic Risotto"));
    const variant = await createRecipe(db, recipe("Synthetic Risotto", { variant: "Végétarien" }));
    expect(variant.variant).toBe("vegetarien");
    const error = await failure(createRecipe(db, recipe("Synthetic Risotto", { variant: "VEGETARIEN" })));
    expect(error).toBeInstanceOf(DuplicateRecipeError);
  });
});
