/** The result of one check, whichever provider made it. */
export interface CheckResult {
  /** Whether the check succeeded. */
  ok: boolean;
}

/** One check kind (WTC-005): how a kind of check says whether its target is up. */
export interface CheckKindDefinition {
  isUp(check: CheckResult): boolean;
}
