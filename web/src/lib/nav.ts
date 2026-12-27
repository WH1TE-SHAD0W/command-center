import type { NavKey } from "../themes/types";

/** The pages that exist. The navigation shows only these (THM-008 AC3). */
export const PAGES: Partial<Record<NavKey, string>> = {
  bridge: "/",
  routines: "/routines",
  eveningLog: "/evening-log",
  replicator: "/kitchen",
};
