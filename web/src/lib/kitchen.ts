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
