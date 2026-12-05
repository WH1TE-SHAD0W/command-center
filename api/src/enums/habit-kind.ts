import { z } from "zod";

/** The habit kinds (HAB-001). Adding a kind is one new file in `kinds/habits/` plus one map entry. */
export enum HabitKind {
  YesNo = "yes_no",
  Counted = "counted",
}

export const habitKindSchema = z.enum(HabitKind);
