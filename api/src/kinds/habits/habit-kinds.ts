import { HabitKind } from "../../enums/habit-kind";
import type { HabitKindDefinition } from "./habit-kind";
import { countedKind } from "./counted";
import { yesNoKind } from "./yes-no";

/** The registry of habit kinds (HAB-001 AC1): one map entry per kind. */
export const habitKinds: Record<HabitKind, HabitKindDefinition<unknown>> = {
  [HabitKind.YesNo]: yesNoKind as HabitKindDefinition<unknown>,
  [HabitKind.Counted]: countedKind as HabitKindDefinition<unknown>,
};

export type HabitKindParse =
  | { ok: true; kind: HabitKind; config: unknown }
  | { ok: false; field: "kind" | "config"; message: string };

/**
 * Checks a kind and its JSON config together (HAB-001 AC4). An unknown kind, or a config that does
 * not match its kind, is refused with a field-level error.
 */
export function parseHabitKind(kind: unknown, config: unknown): HabitKindParse {
  const known = Object.values(HabitKind) as string[];
  if (typeof kind !== "string" || !known.includes(kind)) {
    return { ok: false, field: "kind", message: "unknown habit kind" };
  }
  const parsed = habitKinds[kind as HabitKind].configSchema.safeParse(config);
  if (!parsed.success) {
    return { ok: false, field: "config", message: "config does not match the habit kind" };
  }
  return { ok: true, kind: kind as HabitKind, config: parsed.data };
}
