import { TargetStatus } from "../../enums/target-status";
import type { CheckKindDefinition, CheckResult } from "./check-kind";

/** What is known about a target when its status is asked for. */
export interface TargetState {
  /** The target's last check, or `null` when it was never checked. */
  lastCheck: CheckResult | null;
  /** Whether its monitor is paused. Muting a target (WTC-008) does not pause its monitor. */
  paused: boolean;
}

/**
 * A target's status, from its last check (WTC-006). A paused monitor is `no_data` even when it was
 * checked before, because that check no longer says anything about now.
 */
export function targetStatus(kind: CheckKindDefinition, state: TargetState): TargetStatus {
  if (state.paused || state.lastCheck === null) return TargetStatus.NoData;
  return kind.isUp(state.lastCheck) ? TargetStatus.Up : TargetStatus.Down;
}
