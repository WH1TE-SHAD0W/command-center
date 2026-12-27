import type { CallToolResult } from "@modelcontextprotocol/server";
import { createDb } from "../db";
import type { McpRegistrar } from "../modules";
import {
  CheckinDuplicateError,
  CheckinNotFoundError,
  CheckinValidationError,
  submitCheckin,
  updateCheckin,
  type CheckinAcknowledgement,
} from "../services/checkins";
import { submitCheckinSchema, updateCheckinSchema } from "../validation/checkins";

/**
 * The check-ins' MCP tools, for Hermes (CHK-005). They only validate and call the check-ins service.
 * No tool reads a check-in back, and every response is an acknowledgement without the answers.
 */

const refuse = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

/** Turns the service's errors into text Hermes can relay (CHK-005 AC4, AC5). */
async function acknowledged(
  tool: string,
  run: () => Promise<CheckinAcknowledgement>,
): Promise<CallToolResult> {
  try {
    const { id, day, duplicate } = await run();
    return { content: [{ type: "text", text: JSON.stringify({ id, day, duplicate }) }] };
  } catch (error) {
    if (error instanceof CheckinValidationError) return refuse(`Invalid input: ${JSON.stringify(error.fields)}`);
    if (error instanceof CheckinDuplicateError) {
      return refuse(
        `A check-in for ${error.day} is already submitted (id ${error.checkinId}). ` +
          "Use update_checkin with this id to change it.",
      );
    }
    if (error instanceof CheckinNotFoundError) return refuse("No check-in has this id.");
    // Only the error's name: a database message carries the query's parameters, which are the answers.
    console.error(`${tool} failed: ${error instanceof Error ? error.name : "NonError"}`);
    return refuse("The check-in could not be stored. Try again.");
  }
}

export const registerCheckinTools: McpRegistrar = (server, context) => {
  const db = createDb(context.env.DB);

  server.registerTool(
    "submit_checkin",
    {
      description:
        "Submit the owner's nightly check-in: 1 to 20 answers, each { question, answer } with at most " +
        "2000 characters. Leave day out for tonight's check-in: the app works it out (a day ends at " +
        "03:00 Europe/Dublin). Give day (YYYY-MM-DD) only to backfill a past day. externalId is your " +
        "own id for this check-in: reuse it when you retry, and nothing is stored twice. There is one " +
        "check-in per day. Returns id, day and duplicate, never the answers: keep the id to correct it.",
      inputSchema: submitCheckinSchema,
    },
    (input) => acknowledged("submit_checkin", () => submitCheckin(db, context.events, input)),
  );

  server.registerTool(
    "update_checkin",
    {
      description:
        "Correct a submitted check-in by its id. The answers you give replace the whole list, so send " +
        "all of them, not only the changed one. The day and the submission time stay as they were. " +
        "Returns id, day and duplicate (always false), never the answers.",
      inputSchema: updateCheckinSchema,
    },
    (input) => acknowledged("update_checkin", () => updateCheckin(db, input)),
  );
};
