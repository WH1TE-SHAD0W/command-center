// PLT-015 AC4: reads the committed wrangler.jsonc, collected by vitest.architecture.config.ts.
import { describe, expect, inject, it } from "vitest";

/** api/wrangler.jsonc with its whole-line `//` comments removed. */
function apiConfig(): { triggers?: { crons?: string[] } } {
  const text = inject("bypass").configs["api/wrangler.jsonc"];
  return JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
}

describe("PLT-015 #104 the cron trigger", () => {
  it("PLT-015 AC4: the API has exactly one cron trigger, every 5 minutes", () => {
    expect(apiConfig().triggers).toEqual({ crons: ["*/5 * * * *"] });
  });
});
