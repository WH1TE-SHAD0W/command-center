import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createDb } from "../db";
import type { McpRegistrar } from "../modules";
import {
  archiveHabit,
  createHabit,
  HabitArchivedError,
  HabitNotFoundError,
  HabitValidationError,
  listHabits,
  logHabitEvent,
  updateHabit,
} from "../services/habits";
import { createHabitSchema, logHabitEventSchema, updateHabitSchema } from "../validation/habits";

/** The habits' MCP tools, for Hermes (HAB-013). They only validate and call the habits service. */

const habitId = z.number().int().positive();

const reply = (value: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});

const refuse = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

/**
 * Only the error's name and any SQL keyword are logged. A database message carries the values it
 * was given, which are habit data, so it is not logged.
 */
function failureReason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const detail = String(error.cause ?? error.message).match(/no such table: \w+|SQLITE_[A-Z_]+/g);
  return [error.name, ...(detail ?? [])].join(", ");
}

/** Turns the service's errors into text Hermes can relay (HAB-013 AC3). */
async function answer(tool: string, run: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return reply(await run());
  } catch (error) {
    if (error instanceof HabitValidationError) return refuse(`Invalid input: ${JSON.stringify(error.fields)}`);
    if (error instanceof HabitArchivedError) return refuse("This habit is archived, so it cannot be ticked.");
    if (error instanceof HabitNotFoundError) return refuse("No habit has this id.");
    console.error(`${tool} failed: ${failureReason(error)}`);
    return refuse("The habits could not complete this. Try again.");
  }
}

export const registerHabitTools: McpRegistrar = (server, context) => {
  const db = createDb(context.env.DB);

  server.registerTool(
    "list_habits",
    {
      description:
        "List every habit, archived and irregular ones included, in the owner's order. " +
        "An archived habit has archived_at set; it can no longer be ticked.",
      inputSchema: z.strictObject({}),
    },
    () => answer("list_habits", async () => ({ habits: await listHabits(db) })),
  );

  server.registerTool(
    "create_habit",
    {
      description:
        "Create a habit. Name, kind, schedule and xpEquation (the stats it feeds, each with an " +
        "optional weight) are required. Duplicate names are allowed.",
      inputSchema: createHabitSchema,
    },
    (input) => answer("create_habit", () => createHabit(db, input)),
  );

  server.registerTool(
    "update_habit",
    {
      description: "Change a habit by id. Only the given fields change.",
      inputSchema: updateHabitSchema.extend({ id: habitId }),
    },
    ({ id, ...changes }) => answer("update_habit", () => updateHabit(db, id, changes)),
  );

  server.registerTool(
    "archive_habit",
    {
      description:
        "Archive a habit by id. Nothing is deleted and nothing is unarchived: its past points stay.",
      inputSchema: z.strictObject({ id: habitId }),
    },
    ({ id }) => answer("archive_habit", () => archiveHabit(db, id)),
  );

  server.registerTool(
    "log_habit_event",
    {
      description:
        "Log a tick (value 1) or an untick (value -1) of a habit by id. The time defaults to now; " +
        "occurredAt, a datetime with an offset, backfills it. A future day is refused. Send an " +
        "externalId to make a retry safe: the same call again stores nothing new and returns the " +
        "original event. Every event needs an id of its own, across all habits: never share one " +
        "between two habits, or between a tick and its untick.",
      inputSchema: z.strictObject({ id: habitId, ...logHabitEventSchema.shape }),
    },
    ({ id, ...input }) => answer("log_habit_event", () => logHabitEvent(db, id, input)),
  );
};
