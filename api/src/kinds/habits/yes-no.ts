import { z } from "zod";
import type { HabitKindDefinition } from "./habit-kind";

/** A yes/no habit has no config. Its day is done (1) or not done (0), clamped from the event sum. */
export const yesNoKind: HabitKindDefinition<Record<string, never>> = {
  configSchema: z.object({}).strict(),
  completion: (_config, dayValueSum) => Math.min(Math.max(dayValueSum, 0), 1),
};
