import type { Context } from "hono";
import { createFactory } from "hono/factory";
import type { AppEnv } from "../app";
import { createDb } from "../db";
import {
  archiveHabit,
  createHabit,
  getHabit,
  HabitArchivedError,
  HabitNotFoundError,
  HabitValidationError,
  listActiveHabits,
  listHabitEvents,
  listTodayHabits,
  logHabitEvent,
  reorderHabits,
  routineSummary,
  updateHabit,
} from "../services/habits";

/** The habits' HTTP usage (HAB-014): read the request, call the service, shape the response. */

const factory = createFactory<AppEnv>();
const db = (c: Context<AppEnv>) => createDb(c.env.DB);

/** The JSON body. Anything that is not JSON is invalid input (HAB-014 AC3). */
async function body(c: Context<AppEnv>): Promise<unknown> {
  const text = await c.req.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new HabitValidationError({ input: ["the body must be JSON"] });
  }
}

/** The `:id` path parameter as a positive whole number; anything else is invalid input. */
function habitId(c: Context<AppEnv>): number {
  const raw = c.req.param("id")!;
  const id = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 1) {
    throw new HabitValidationError({ id: ["a habit id is a positive whole number"] });
  }
  return id;
}

/**
 * Turns the service's errors into status codes (HAB-014 AC3). Anything else is a 500; only its
 * type is logged, never the habit's values.
 */
export function habitsError(error: Error, c: Context<AppEnv>) {
  if (error instanceof HabitValidationError) {
    return c.json({ error: "invalid input", fields: error.fields }, 400);
  }
  if (error instanceof HabitNotFoundError) return c.json({ error: "habit not found" }, 404);
  if (error instanceof HabitArchivedError) return c.json({ error: "habit is archived" }, 409);
  console.error(`habit request failed: ${error.name}`);
  return c.json({ error: "internal error" }, 500);
}

/** `GET /api/habits`: every active habit in the owner's order (HAB-014 AC1, HAB-006 AC2). */
export const list = factory.createHandlers(async (c) =>
  c.json({ habits: await listActiveHabits(db(c)) }),
);

/** `POST /api/habits`: create a habit (HAB-005). */
export const create = factory.createHandlers(async (c) =>
  c.json(await createHabit(db(c), await body(c)), 201),
);

/** `GET /api/habits/today`: today's active habits with their tick state and due flag (HAB-009). */
export const today = factory.createHandlers(async (c) => c.json(await listTodayHabits(db(c))));

/** `GET /api/habits/summary`: this cycle and the one before, for the Routines cards (HAB-020). */
export const summary = factory.createHandlers(async (c) => c.json(await routineSummary(db(c))));

/** `PUT /api/habits/order`: set the manual order of the active habits (HAB-017 AC1). */
export const reorder = factory.createHandlers(async (c) =>
  c.json({ habits: await reorderHabits(db(c), await body(c)) }),
);

/** `GET /api/habits/:id`: one habit, archived ones included (HAB-006 AC2). */
export const get = factory.createHandlers(async (c) =>
  c.json(await getHabit(db(c), habitId(c))),
);

/** `PATCH /api/habits/:id`: change only the given fields (HAB-005 AC2). */
export const update = factory.createHandlers(async (c) =>
  c.json(await updateHabit(db(c), habitId(c), await body(c))),
);

/** `POST /api/habits/:id/archive`: archive a habit; nothing is deleted (HAB-006 AC1). */
export const archive = factory.createHandlers(async (c) =>
  c.json(await archiveHabit(db(c), habitId(c))),
);

/** `POST /api/habits/:id/events`: log a tick (+1) or an untick (-1) (HAB-007). */
export const logEvent = factory.createHandlers(async (c) =>
  c.json(await logHabitEvent(db(c), habitId(c), await body(c)), 201),
);

/** `GET /api/habits/:id/events?from=&to=`: the habit's events in a range of owner's days (HAB-014). */
export const listEvents = factory.createHandlers(async (c) =>
  c.json({
    events: await listHabitEvents(db(c), habitId(c), {
      from: c.req.query("from"),
      to: c.req.query("to"),
    }),
  }),
);
