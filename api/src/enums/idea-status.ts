import { z } from "zod";

/**
 * Where an idea stands (IDA-001). Any status can move to any other (IDA-003). Adding a status is a
 * code change here, with no migration (ADR 0011 rule 5); its colour comes from the theme (THM-002).
 */
export enum IdeaStatus {
  New = "new",
  Exploring = "exploring",
  Done = "done",
  Dropped = "dropped",
}

/** Validates a status at the edge (HTTP routes and MCP tools); rejects anything not listed. */
export const ideaStatusSchema = z.enum(IdeaStatus);
