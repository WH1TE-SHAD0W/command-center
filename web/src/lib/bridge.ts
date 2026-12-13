import type { NavKey } from "../themes/types";
import { PAGES } from "./nav";

/**
 * The line from Hermes on the Bridge. None is written for now, so pages show no line (THM-005 AC3).
 * The component stays hidden without a text.
 */
export const HERMES_LINE: string | undefined = undefined;

/**
 * The module nodes around the centre, in the design's positions (docs/design/zora/bridge.html), as
 * percentages of the field. Ideas has no node yet.
 */
export const BRIDGE_NODES: { key: NavKey; x: number; y: number }[] = [
  { key: "routines", x: 22, y: 10 },
  { key: "record", x: 78, y: 10 },
  { key: "eveningLog", x: 92, y: 50 },
  { key: "replicator", x: 78, y: 90 },
  { key: "systems", x: 22, y: 90 },
  { key: "tasks", x: 8, y: 50 },
];

/** A node opens its module's page only when that page exists (THM-008 AC3). */
export const nodeHref = (key: NavKey): string | undefined => PAGES[key];
