import { RecipeType } from "../../../api/src/enums/recipe-type";
import { BINDING_BASE_URL, forwardedHeaders, type ApiFailure } from "./api";

/** The menu's data (KIT-013): reads over the binding, and grouping. */

export interface Dish {
  id: string;
  name: string;
  type: string;
  servings: number | null;
  tags: string[];
}

export const COURSES = Object.values(RecipeType);

export type DishList = { ok: true; dishes: Dish[] } | ({ ok: false } & ApiFailure);

/** Active dishes, or those matching `query` (KIT-008). Never throws. */
export async function listDishes(api: Fetcher, request: Request, query = ""): Promise<DishList> {
  const url = new URL("/api/kitchen/recipes", BINDING_BASE_URL);
  if (query) url.searchParams.set("q", query);
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    // A query the API cannot search for (only punctuation, or too long) matches nothing.
    if (query && res.status === 400) return { ok: true, dishes: [] };
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    const { recipes } = (await res.json()) as { recipes: Dish[] };
    return { ok: true, dishes: recipes };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/** The dishes per type, in menu order (KIT-001); types without dishes are left out. */
export function groupByCourse(dishes: Dish[], course?: string) {
  return COURSES.filter((type) => !course || type === course)
    .map((type) => ({ type, dishes: dishes.filter((dish) => dish.type === type) }))
    .filter((group) => group.dishes.length > 0);
}

/** One photo of a recipe, as the API lists it (KIT-014 AC2): active only, newest first. */
export interface DishPhoto {
  id: string;
  r2Key: string;
  createdAt: string;
}

/** One ingredient as the API stores it (KIT-003 AC2). Amount, unit and note may be empty. */
export interface Ingredient {
  name: string;
  amount: number | null;
  unit: string | null;
  note: string | null;
}

/**
 * A whole recipe for its page (KIT-014). `archivedAt` is set for an archived one. `ingredients`
 * is the list in the order the owner gave it (KIT-017).
 */
export interface Recipe extends Dish {
  variant: string;
  sourceUrl: string | null;
  archivedAt: string | null;
  ingredients: Ingredient[];
  steps: string[] | null;
  photos: DishPhoto[];
}

export type RecipeResult =
  | { ok: true; recipe: Recipe }
  | { ok: false; reason: "not-found" }
  | ({ ok: false } & ApiFailure);

/** One recipe by id, archived ones included (KIT-014 AC4). Never throws. */
export async function getDish(api: Fetcher, request: Request, id: string): Promise<RecipeResult> {
  const url = new URL(`/api/kitchen/recipes/${encodeURIComponent(id)}`, BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), { headers: forwardedHeaders(request) });
    if (res.status === 404) return { ok: false, reason: "not-found" };
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    return { ok: true, recipe: (await res.json()) as Recipe };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/**
 * Archives or unarchives a recipe through the API's existing routes (KIT-019 AC1, KIT-007). Nothing
 * is deleted. Never throws: failures come back as `ok: false`.
 */
export async function setArchived(
  api: Fetcher,
  request: Request,
  id: string,
  archive: boolean,
): Promise<{ ok: true } | ({ ok: false } & ApiFailure)> {
  const action = archive ? "archive" : "unarchive";
  const url = new URL(`/api/kitchen/recipes/${encodeURIComponent(id)}/${action}`, BINDING_BASE_URL);
  try {
    const res = await api.fetch(url.toString(), {
      method: "POST",
      headers: { ...forwardedHeaders(request), "content-type": "application/json" },
      body: "{}",
    });
    if (!res.ok) return { ok: false, reason: "status", status: res.status };
    return { ok: true };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/**
 * The source link's target and its hostname as text (KIT-014 AC1). Only http and https links are
 * linked; anything else shows no link.
 */
export function sourceLink(sourceUrl: string | null): { href: string; host: string } | null {
  if (!sourceUrl) return null;
  try {
    const url = new URL(sourceUrl);
    return url.protocol === "https:" || url.protocol === "http:"
      ? { href: url.href, host: url.hostname }
      : null;
  } catch {
    return null;
  }
}
