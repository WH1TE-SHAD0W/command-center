// FAC-016: the local login bypass is never committed or deployed. The files and the hook's verdicts are
// collected by vitest.architecture.config.ts, because the test files have no Node types.
import { describe, expect, inject, it } from "vitest";

declare module "vitest" {
  export interface ProvidedContext {
    bypass: {
      hook: { name: string; blocked: boolean; expected: boolean }[];
      settings: string;
      gitignore: string;
      trackedDevVars: string[];
      configs: Record<string, string>;
    };
  }
}

const bypass = inject("bypass");

describe("FAC-016 the local login bypass is never committed or deployed", () => {
  it("FAC-016 AC1: the hook is registered and blocks each way of leaking the switch", () => {
    expect(bypass.settings).toContain("dev-bypass-guard.mjs");
    expect(bypass.hook.length).toBeGreaterThan(8);
    expect(bypass.hook.filter((c) => c.blocked !== c.expected).map((c) => c.name)).toEqual([]);
  });

  it("FAC-016 AC2: no committed file switches it on, and .dev.vars stays out of git", () => {
    expect(bypass.gitignore).toContain("**/.dev.vars");
    expect(bypass.trackedDevVars).toEqual([]);
    expect(Object.keys(bypass.configs)).toContain("api/wrangler.jsonc");
    const on = Object.entries(bypass.configs).filter(([, text]) =>
      /\bENVIRONMENT\b["']?\s*[:=]\s*["']?development/i.test(text),
    );
    expect(on.map(([path]) => path)).toEqual([]);
  });
});
