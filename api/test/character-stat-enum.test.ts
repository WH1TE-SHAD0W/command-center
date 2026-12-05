import { describe, it, expect } from "vitest";
import { CharacterStat, characterStatSchema } from "../src/enums/character-stat";

describe("#114 shared character stat enum", () => {
  it("CHR-001 AC1: the character has one to six stats; the shared list holds exactly six", () => {
    expect(Object.values(CharacterStat)).toHaveLength(6);
  });

  it("CHR-001 AC3: CharacterStat contains exactly the six fixed values", () => {
    expect(Object.values(CharacterStat)).toEqual([
      "finance",
      "physique",
      "mind",
      "craft",
      "social",
      "values",
    ]);
  });

  it("CHR-001 AC3: characterStatSchema accepts every listed stat", () => {
    for (const stat of Object.values(CharacterStat)) {
      expect(characterStatSchema.parse(stat)).toBe(stat);
    }
  });

  it("CHR-001 AC3: characterStatSchema refuses a stat that is not in the list", () => {
    expect(characterStatSchema.safeParse("strength").success).toBe(false);
    expect(characterStatSchema.safeParse("Finance").success).toBe(false);
    expect(characterStatSchema.safeParse("").success).toBe(false);
  });

  it("CHR-001 AC2: a stat is never archived, so the enum has no archived or retired value", () => {
    const values: string[] = Object.values(CharacterStat);
    expect(values.some((v) => /archiv|retir|delet/i.test(v))).toBe(false);
    expect(characterStatSchema.safeParse("archived").success).toBe(false);
  });

  it("CHR-001 AC4: the enum holds stat keys only, with no display names or translations", () => {
    for (const value of Object.values(CharacterStat)) {
      expect(value).toBe(value.toLowerCase());
      expect(value).not.toMatch(/[\s/]/);
    }
  });
});
