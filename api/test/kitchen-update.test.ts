import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db";
import { RecipeType } from "../src/enums/recipe-type";
import {
  archiveRecipe,
  createRecipe,
  DuplicateRecipeError,
  getRecipe,
  listRecipes,
  RecipeNotFoundError,
  RecipeValidationError,
  searchRecipes,
  unarchiveRecipe,
  updateRecipe,
} from "../src/services/kitchen";

// Synthetic recipes only (the repository is public). Each test uses its own names.
const db = createDb(env.DB);
const make = (name: string, extra: object = {}) =>
  createRecipe(db, { name, type: RecipeType.Main, ...extra });
const ids = async (includeArchived?: boolean) =>
  (await listRecipes(db, { includeArchived })).map((r) => r.id);

describe("#19 update and archive recipes", () => {
  it("KIT-006 AC1: changes only the given fields and keeps the search index in step", async () => {
    const created = await make("Synthetic Goulash", { servings: 4, steps: ["Stir."] });
    const updated = await updateRecipe(db, created.id, { servings: 6, ingredients: [{ name: "paprikatest" }] });
    expect(updated).toMatchObject({ name: "Synthetic Goulash", servings: 6, steps: ["Stir."] });
    expect((await searchRecipes(db, { q: "paprikatest" })).map((r) => r.id)).toEqual([created.id]);
    expect(await updateRecipe(db, created.id, {})).toEqual(updated);
    expect((await updateRecipe(db, created.id, { steps: null })).steps).toBeNull();
  });

  it("KIT-006 AC1: re-validates the given fields and refuses an unknown id", async () => {
    const created = await make("Synthetic Soup Base");
    for (const input of [{ type: "feast" }, { name: " " }, { servings: 101 }, { archivedAt: null }]) {
      await expect(updateRecipe(db, created.id, input)).rejects.toBeInstanceOf(RecipeValidationError);
    }
    await expect(updateRecipe(db, "missing", { servings: 2 })).rejects.toBeInstanceOf(RecipeNotFoundError);
  });

  it("KIT-006 AC2: a new name or variant runs the duplicate check; its own name does not", async () => {
    const first = await make("Synthetic Dumpling");
    const second = await make("Synthetic Noodle");
    await expect(updateRecipe(db, second.id, { name: "SYNTHETIC DUMPLING" })).rejects.toMatchObject({
      existing: { id: first.id },
    });
    expect((await updateRecipe(db, first.id, { name: "Synthetic Dúmpling" })).name).toBe("Synthetic Dúmpling");
    const renamed = await updateRecipe(db, second.id, { name: "Synthetic Dumpling", variant: "Vegan" });
    expect(renamed.variant).toBe("vegan");
    await expect(updateRecipe(db, second.id, { variant: "" })).rejects.toBeInstanceOf(DuplicateRecipeError);
  });

  it("KIT-007 AC1: archiving sets archived_at, and archiving twice is harmless", async () => {
    const created = await make("Synthetic Twice");
    const archived = await archiveRecipe(db, created.id);
    expect(archived.archivedAt).toBeInstanceOf(Date);
    expect(await archiveRecipe(db, created.id)).toEqual(archived);
  });

  it("KIT-007 AC2: lists leave archived recipes out by default; get returns them marked", async () => {
    const created = await make("Synthetic Hidden");
    await archiveRecipe(db, created.id);
    expect(await ids()).not.toContain(created.id);
    expect(await ids(true)).toContain(created.id);
    expect((await getRecipe(db, created.id)).archivedAt).toBeInstanceOf(Date);
  });

  it("KIT-007 AC3: unarchiving clears archived_at", async () => {
    const created = await make("Synthetic Return");
    await archiveRecipe(db, created.id);
    expect((await unarchiveRecipe(db, created.id)).archivedAt).toBeNull();
    expect(await ids()).toContain(created.id);
  });

  it("KIT-007 AC4: unarchiving a duplicate is refused until a new variant label is given", async () => {
    const old = await make("Synthetic Revival");
    await archiveRecipe(db, old.id);
    const active = await make("Synthetic Revival");

    await expect(unarchiveRecipe(db, old.id)).rejects.toMatchObject({ existing: { id: active.id } });
    expect((await getRecipe(db, old.id)).archivedAt).toBeInstanceOf(Date);

    const revived = await unarchiveRecipe(db, old.id, { variant: "Grandma's" });
    expect(revived).toMatchObject({ archivedAt: null, variant: "grandma's" });
  });
});
