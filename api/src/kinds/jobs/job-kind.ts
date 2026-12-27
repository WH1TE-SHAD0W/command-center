import type { z } from "zod";

/** What a kind sees of a finished run when it sums the run up. */
export interface JobRunReport<Payload> {
  /** The text of the run's output, as reported (JOB-002). */
  readonly summary: string | null;
  readonly payload: Payload;
}

/**
 * One job kind (JOB-001). A job that needs data of its own is a new kind: it validates the job's
 * JSON config and each run's JSON payload with its own schemas.
 */
export interface JobKindDefinition<Config = unknown, Payload = unknown> {
  /** What the kind is called when a job is shown. */
  readonly label: string;
  readonly configSchema: z.ZodType<Config>;
  readonly payloadSchema: z.ZodType<Payload>;
  /** One line that sums a run up, or null when the run has nothing to say. */
  summarise(run: JobRunReport<Payload>): string | null;
}
