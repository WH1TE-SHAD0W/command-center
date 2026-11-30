import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { RecipeTag } from "../src/enums/recipe-tag";
import { RecipeType } from "../src/enums/recipe-type";
import { kitchenRecipes } from "../src/schema";
import { createRecipe, RecipeValidationError, searchRecipes } from "../src/services/kitchen";

// Synthetic recipes only (the repository is public).
const db = createDb(env.DB);
const names = async (q: string) => (await searchRecipes(db, { q })).map((r) => r.name);
const update = (id: string, set: Partial<typeof kitchenRecipes.$inferInsert>) =>
  db.update(kitchenRecipes).set(set).where(eq(kitchenRecipes.id, id));

describe("#20 search recipes with FTS5", () => {
  beforeAll(async () => {
    await createRecipe(db, {
      name: "Bryndzové halušky",
      type: RecipeType.Main,
      tags: [RecipeTag.Slovak, RecipeTag.SundayDish],
      ingredients: [{ name: "testovací syr", note: "unsearchednote" }, { name: "potato" }],
    });
    await createRecipe(db, { name: "Synthetic Cake", type: RecipeType.Dessert, tags: [RecipeTag.Sweet] });
  });

  it("KIT-008 AC1: the index exists with a tokenizer that removes diacritics", async () => {
    const row = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE name = 'kitchen_recipes_fts'").first<{
      sql: string;
    }>();
    expect(row?.sql).toContain("remove_diacritics 2");
    expect(env.TEST_MIGRATIONS.map((m) => m.name)).toContain("0001_kitchen_recipes_fts.sql");
  });

  it("KIT-008 AC2: finds by name, tag and ingredient name, ignoring accents", async () => {
    for (const q of ["halusky", "HALUŠKY", "slovak", "sunday-dish", "syr", "testovaci"]) {
      expect(await names(q), q).toEqual(["Bryndzové halušky"]);
    }
    expect(await names("sweet")).toEqual(["Synthetic Cake"]);
    expect(await names("unsearchednote")).toEqual([]);
  });

  it("KIT-008 AC2: finds a name written in another script", async () => {
    await createRecipe(db, { name: "합성 요리", type: RecipeType.Main });
    expect(await names("합성")).toEqual(["합성 요리"]);
  });

  it("KIT-008 AC3: archived recipes are not returned, and the index follows updates", async () => {
    const pie = await createRecipe(db, { name: "Synthetic Plum Pie", type: RecipeType.Dessert });
    expect(await names("plum")).toEqual(["Synthetic Plum Pie"]);

    await update(pie.id, { name: "Synthetic Pear Pie", ingredients: [{ name: "quince" }], tags: [RecipeTag.Bbq] });
    expect(await names("plum")).toEqual([]);
    for (const q of ["pear", "quince", "bbq"]) expect(await names(q), q).toEqual(["Synthetic Pear Pie"]);

    await update(pie.id, { archivedAt: new Date() });
    expect(await names("pear")).toEqual([]);
    await update(pie.id, { archivedAt: null });
    expect(await names("pear")).toEqual(["Synthetic Pear Pie"]);
  });

  it("KIT-008 AC4: empty, wordless and over-long queries are refused; query syntax is plain text", async () => {
    for (const q of ["", "   ", '"*', "x".repeat(101)]) {
      await expect(searchRecipes(db, { q }), q).rejects.toBeInstanceOf(RecipeValidationError);
    }
    expect(await names("x".repeat(100))).toEqual([]);
    expect(await names('halusky" OR "cake')).toEqual([]);
    expect(await names("name:cake NOT")).toEqual([]);
  });

  it("KIT-008 AC5: each word matches the start of a word, and every word must match", async () => {
    expect(await names("halus")).toEqual(["Bryndzové halušky"]);
    expect(await names("bryn slov pot")).toEqual(["Bryndzové halušky"]);
    expect(await names("halusky cake")).toEqual([]);
    expect(await names("usky")).toEqual([]);
  });
});
