import type { CheckKindDefinition } from "./check-kind";
import { httpsKind } from "./https";

/**
 * The registry of check kinds (WTC-005 AC1). The valid keys come from this map, so adding a kind is
 * one new file plus one entry here (WTC-005 AC2).
 */
export const checkKinds = {
  https: httpsKind,
} satisfies Record<string, CheckKindDefinition>;

/** A check kind's key: a target's `type` (WTC-001). */
export type CheckKind = keyof typeof checkKinds;

export type CheckKindParse = { ok: true; kind: CheckKind } | { ok: false; message: string };

/** Checks a kind's key; one that is not in the map is refused, without echoing it (WTC-005 AC3). */
export function parseCheckKind(kind: unknown): CheckKindParse {
  if (typeof kind !== "string" || !Object.hasOwn(checkKinds, kind)) {
    return { ok: false, message: "unknown check kind" };
  }
  return { ok: true, kind: kind as CheckKind };
}
