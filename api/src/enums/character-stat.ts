import { z } from "zod";

/**
 * The six character stats (CHR-001). One shared fixed list that the habits module (HAB-004) and the
 * character module both use, so neither imports the other's files (ADR 0011 rule 5).
 *
 * Stats are never archived and never deleted: they stay the same for the whole life of the app.
 * Display names and translations are not stored here; the theme layer (THM-001, THM-002) gives them.
 */
export enum CharacterStat {
  Finance = "finance",
  Physique = "physique",
  Mind = "mind",
  Craft = "craft",
  Social = "social",
  Values = "values",
}

/** Validates a stat at the edge (HTTP routes and MCP tools); rejects anything not listed. */
export const characterStatSchema = z.enum(CharacterStat);
