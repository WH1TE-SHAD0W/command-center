import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createDb } from "../db";
import type { McpRegistrar } from "../modules";
import type { KitchenRecipe } from "../schema/kitchen";
import {
  createRecipe,
  DuplicateRecipeError,
  getRecipe,
  RecipeNotFoundError,
  RecipeValidationError,
  searchRecipes,
  updateRecipe,
} from "../services/kitchen";
import { createRecipeSchema, searchRecipesSchema, updateRecipeSchema } from "../validation/kitchen";

/** The kitchen's MCP tools (KIT-010). They only validate and call the kitchen service. */

const idSchema = z.string().min(1).max(64);

const reply = (value: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});

const refuse = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

/**
 * What may be logged about an unexpected failure: its type, the SQLite code and a missing table's
 * name. Never the message itself, which can carry recipe values.
 */
function reason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const detail = String(error.cause ?? error.message).match(/no such table: \w+|SQLITE_[A-Z_]+/g);
  return [error.name, ...(detail ?? [])].join(", ");
}

/** Turns the service's errors into text Hermes can relay. Recipes are personal: none are logged. */
async function answer(tool: string, run: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return reply(await run());
  } catch (error) {
    if (error instanceof DuplicateRecipeError) {
      const { id, name } = error.existing;
      return refuse(
        `A recipe with this name and variant already exists: "${name}" (id ${id}). ` +
          "Update that recipe, or ask the owner for a different variant label and try again.",
      );
    }
    if (error instanceof RecipeNotFoundError) return refuse("No recipe has this id.");
    if (error instanceof RecipeValidationError) {
      return refuse(`Invalid input: ${JSON.stringify(error.fields)}`);
    }
    // A database error message carries the query's values, so it is not passed on.
    console.error(`${tool} failed: ${reason(error)}`);
    return refuse("The kitchen could not complete this. Try again.");
  }
}

const summary = ({ id, name, variant, type, tags, servings }: KitchenRecipe) => ({
  id,
  name,
  variant,
  type,
  tags,
  servings,
});

export const registerKitchenTools: McpRegistrar = (server, context) => {
  const db = createDb(context.env.DB);

  server.registerTool(
    "search_recipes",
    {
      description:
        "Search the owner's cooked recipes by name, tag or ingredient, ignoring accents. " +
        "Each word matches the start of a word, and all words must match. " +
        "Search before creating a recipe.",
      inputSchema: searchRecipesSchema,
    },
    (input) => answer("search_recipes", async () => ({ recipes: (await searchRecipes(db, input)).map(summary) })),
  );

  server.registerTool(
    "get_recipe",
    {
      description: "Get one recipe with every field, by its id.",
      inputSchema: z.strictObject({ id: idSchema }),
    },
    ({ id }) => answer("get_recipe", () => getRecipe(db, id)),
  );

  server.registerTool(
    "create_recipe",
    {
      description:
        "Save a dish the owner cooked. Only name and type are required; record only what the " +
        "owner gave. A dish that already exists is refused; a genuine variant needs a variant label.",
      inputSchema: createRecipeSchema,
    },
    (input) => answer("create_recipe", () => createRecipe(db, input)),
  );

  server.registerTool(
    "update_recipe",
    {
      description:
        "Change a recipe. Only the given fields change; a given list replaces the whole list.",
      inputSchema: updateRecipeSchema.extend({ id: idSchema }),
    },
    ({ id, ...changes }) => answer("update_recipe", () => updateRecipe(db, id, changes)),
  );
};
