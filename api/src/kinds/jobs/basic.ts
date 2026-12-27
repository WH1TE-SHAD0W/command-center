import { z } from "zod";
import type { JobKindDefinition } from "./job-kind";

/** A plain job: no config, and runs carry no payload (an absent or null one is stored as null). */
export const basicKind: JobKindDefinition<Record<string, never>, null> = {
  label: "Basic",
  configSchema: z.object({}).strict(),
  payloadSchema: z.null().default(null),
  // The first line of the output that is not blank.
  summarise: (run) =>
    (run.summary ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line !== "") ?? null,
};
