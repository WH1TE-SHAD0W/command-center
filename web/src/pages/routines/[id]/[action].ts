import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { logTick } from "../../../lib/routines";

// The browser's tick and untick POST (HAB-015 AC1). It only reaches the API's event route over the
// binding. The browser names the action and the server sends the value: +1 for a tick, -1 for an
// untick (HAB-007 AC3), so a page cannot log any other value. Only a same-origin POST is accepted.
export const prerender = false;

// Habit ids are positive whole numbers (HAB-014 AC3). Anything else is not a habit, so it is refused
// here and never forwarded.
const HABIT_ID = /^[1-9]\d*$/;

export const POST: APIRoute = async ({ params, request, url }) => {
  const action = params.action;
  if (action !== "tick" && action !== "untick") return new Response(null, { status: 404 });
  if (!HABIT_ID.test(params.id ?? "")) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== url.origin) return new Response(null, { status: 403 });

  const result = await logTick(env.API, request, Number(params.id), action === "tick" ? 1 : -1);
  if (result.ok) return new Response(null, { status: 204 });
  return new Response(null, { status: result.reason === "status" ? result.status : 502 });
};
