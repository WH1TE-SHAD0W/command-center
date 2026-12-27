import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { JobKindDefinition } from "../src/kinds/jobs/job-kind";
import { jobKinds, parseJobConfig, parseRunPayload } from "../src/kinds/jobs/job-kinds";

// A kind that only this test knows (JOB-001 AC3): one definition, registered with one map entry.
interface SyntheticConfig {
  folder: string;
}
interface SyntheticPayload {
  items: { title: string; size: number }[];
}
const syntheticKind: JobKindDefinition<SyntheticConfig, SyntheticPayload> = {
  label: "Synthetic",
  configSchema: z.object({ folder: z.string().min(1) }).strict(),
  payloadSchema: z
    .object({ items: z.array(z.object({ title: z.string(), size: z.number().int() }).strict()) })
    .strict(),
  summarise: (run) => `${run.payload.items.length} synthetic items`,
};
const withSynthetic = { ...jobKinds, synthetic: syntheticKind };

describe("#59 job kinds (JOB-001)", () => {
  it("JOB-001 AC1: basic is the only kind, with a label, two schemas and a run summary", () => {
    expect(Object.keys(jobKinds)).toEqual(["basic"]);
    expect(jobKinds.basic.label).toBe("Basic");
    expect(jobKinds.basic.configSchema.safeParse({}).success).toBe(true);
    expect(jobKinds.basic.payloadSchema.safeParse(null).success).toBe(true);
    expect(jobKinds.basic.summarise({ summary: null, payload: null })).toBeNull();
  });

  it("JOB-001 AC1: basic accepts a run without a payload, absent or null", () => {
    expect(parseRunPayload("basic", undefined)).toEqual({ ok: true, kind: "basic", payload: null });
    expect(parseRunPayload("basic", null)).toEqual({ ok: true, kind: "basic", payload: null });
  });

  it("JOB-001 AC1: basic sums a run up with the first line of its output that is not blank", () => {
    const summarise = (summary: string | null) => jobKinds.basic.summarise({ summary, payload: null });
    expect(summarise("\n  \r\n  Synthetic backup done  \r\nsecond line")).toBe("Synthetic backup done");
    expect(summarise("")).toBeNull();
    expect(summarise(" \n ")).toBeNull();
  });

  it("JOB-001 AC2: basic takes an empty config, and any other config is refused on its field", () => {
    expect(parseJobConfig("basic", {})).toEqual({ ok: true, kind: "basic", config: {} });
    for (const config of [undefined, null, "text", [], { folder: "synthetic" }]) {
      const result = parseJobConfig("basic", config);
      expect(result).toEqual({ ok: false, fields: { config: [expect.any(String)] } });
    }
  });

  it("JOB-001 AC2: a payload sent to basic is refused on its field", () => {
    for (const payload of [{}, { items: [] }, "text", 0, false]) {
      const result = parseRunPayload("basic", payload);
      expect(result).toEqual({ ok: false, fields: { payload: [expect.any(String)] } });
    }
  });

  it("JOB-001 AC2: each refused field inside a config or a payload is named with its path", () => {
    expect(parseJobConfig("synthetic", { folder: "" }, withSynthetic)).toEqual({
      ok: false,
      fields: { "config.folder": [expect.any(String)] },
    });
    const payload = { items: [{ title: "Synthetic", size: 1.5 }, { title: 2, size: 1 }] };
    expect(parseRunPayload("synthetic", payload, withSynthetic)).toEqual({
      ok: false,
      fields: {
        "payload.items.0.size": [expect.any(String)],
        "payload.items.1.title": [expect.any(String)],
      },
    });
  });

  it("JOB-001 AC2: an error never echoes what was sent, unknown keys included", () => {
    const secret = "synthetic-private-text";
    const results = [
      parseJobConfig("basic", { [secret]: secret }),
      parseRunPayload("basic", secret),
      parseRunPayload("synthetic", { items: secret, [secret]: 1 }, withSynthetic),
      parseJobConfig(secret, {}),
    ];
    for (const result of results) {
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toContain(secret);
    }
  });

  it("JOB-001 AC3: a synthetic kind works from one definition and one map entry, and basic is unchanged", () => {
    expect(parseJobConfig("synthetic", { folder: "synthetic" }, withSynthetic)).toEqual({
      ok: true,
      kind: "synthetic",
      config: { folder: "synthetic" },
    });
    const payload = { items: [{ title: "Synthetic", size: 1 }] };
    expect(parseRunPayload("synthetic", payload, withSynthetic)).toEqual({
      ok: true,
      kind: "synthetic",
      payload,
    });
    expect(withSynthetic.synthetic.summarise({ summary: null, payload })).toBe("1 synthetic items");
    expect(parseRunPayload("basic", null, withSynthetic).ok).toBe(true);
  });

  it("JOB-001 AC4: an unknown kind key is refused, for a config and for a payload", () => {
    const refused = { ok: false, fields: { kind: ["unknown job kind"] } };
    for (const kind of ["synthetic", "Basic", "", "constructor", "__proto__", undefined, null, 1, ["basic"]]) {
      expect(parseJobConfig(kind, {})).toEqual(refused);
      expect(parseRunPayload(kind, null)).toEqual(refused);
    }
  });
});
