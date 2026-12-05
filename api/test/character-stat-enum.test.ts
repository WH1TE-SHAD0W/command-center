import { describe, it, expect } from "vitest";
import { CharacterStat, characterStatSchema } from "../src/enums/character-stat";

describe("#114 shared character stat enum", () => {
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

  it("CHR-001 AC1: the character has at least one and at most six stats", () => {
    const count = Object.values(CharacterStat).length;
    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThanOrEqual(6);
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
});
