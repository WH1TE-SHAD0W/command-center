/**
 * The status of a watchtower target (WTC-006). `no_data` is a target that was never checked or whose
 * monitor is paused. Display words and colours are not stored here; the theme layer gives them
 * (THM-002).
 */
export enum TargetStatus {
  Up = "up",
  Down = "down",
  NoData = "no_data",
}
