import type { z } from "zod";
import { basicKind } from "./basic";
import type { JobKindDefinition } from "./job-kind";

export type JobKindMap = Readonly<Record<string, JobKindDefinition>>;

/** The registry of job kinds (JOB-001 AC1). Adding a kind is one new file plus one entry here. */
export const jobKinds = {
  basic: basicKind,
} satisfies JobKindMap;

/** A registered kind's key, as a job stores it. It follows the map, so there is no list to keep. */
export type JobKind = keyof typeof jobKinds;

/** Messages per field: `kind`, `config`, `payload`, or a path inside one such as `config.target`. */
export type JobFieldErrors = Record<string, string[]>;

export type JobKindParse<Key, Field extends "config" | "payload"> =
  | ({ ok: true; kind: Key } & Record<Field, unknown>)
  | { ok: false; fields: JobFieldErrors };

function errorsUnder(root: "config" | "payload", error: z.ZodError): JobFieldErrors {
  const fields: JobFieldErrors = {};
  for (const issue of error.issues) {
    // Zod quotes unknown keys in its message, and what a client sent is never echoed (JOB-005).
    const message = issue.code === "unrecognized_keys" ? "has an unknown field" : issue.message;
    (fields[[root, ...issue.path.map(String)].join(".")] ??= []).push(message);
  }
  return fields;
}

function findKind(kinds: JobKindMap, kind: unknown): JobKindDefinition | undefined {
  // Own entries only, so that "constructor" is not a kind.
  return typeof kind === "string" && Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
}

const unknownKind = () => ({ ok: false as const, fields: { kind: ["unknown job kind"] } });

/**
 * Checks a kind and a job's config together (JOB-001 AC2, AC4). An unknown kind, or a config its
 * kind's schema refuses, gives field-level errors.
 */
export function parseJobConfig<Kinds extends JobKindMap = typeof jobKinds>(
  kind: unknown,
  config: unknown,
  kinds: Kinds = jobKinds as JobKindMap as Kinds,
): JobKindParse<keyof Kinds & string, "config"> {
  const definition = findKind(kinds, kind);
  if (!definition) return unknownKind();
  const parsed = definition.configSchema.safeParse(config);
  if (!parsed.success) return { ok: false, fields: errorsUnder("config", parsed.error) };
  return { ok: true, kind: kind as keyof Kinds & string, config: parsed.data };
}

/** Checks a run's payload against its job's kind, in the same way (JOB-001 AC2, AC4). */
export function parseRunPayload<Kinds extends JobKindMap = typeof jobKinds>(
  kind: unknown,
  payload: unknown,
  kinds: Kinds = jobKinds as JobKindMap as Kinds,
): JobKindParse<keyof Kinds & string, "payload"> {
  const definition = findKind(kinds, kind);
  if (!definition) return unknownKind();
  const parsed = definition.payloadSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, fields: errorsUnder("payload", parsed.error) };
  return { ok: true, kind: kind as keyof Kinds & string, payload: parsed.data };
}
