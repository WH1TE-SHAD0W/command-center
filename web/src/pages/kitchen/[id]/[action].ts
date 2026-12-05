import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { setArchived } from "../../../lib/kitchen";

// The browser's archive and unarchive POST (KIT-019 AC1). It only reaches the API's existing routes
// over the binding; nothing is deleted (ADR 0009). Only a same-origin POST is accepted, so another
// site cannot archive a dish through the owner's session.
export const prerender = false;

// Recipe ids are `crypto.randomUUID()` (lowercase v4 UUIDs, api/src/schema/kitchen.ts). Anything
// else is not a recipe, so it is refused here and never forwarded.
const RECIPE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const POST: APIRoute = async ({ params, request, url }) => {
  const action = params.action;
  if (action !== "archive" && action !== "unarchive") return new Response(null, { status: 404 });
  if (!RECIPE_ID.test(params.id ?? "")) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== url.origin) return new Response(null, { status: 403 });

  const result = await setArchived(env.API, request, params.id!, action === "archive");
  if (result.ok) return new Response(null, { status: 204 });
  return new Response(null, { status: result.reason === "status" ? result.status : 502 });
};
