import type { CheckKindDefinition } from "./check-kind";

/** An HTTPS check, made by UptimeRobot: the target is up when its request succeeded (WTC-005 AC1). */
export const httpsKind: CheckKindDefinition = {
  isUp: (check) => check.ok,
};
