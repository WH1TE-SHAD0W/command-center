import { createWorker, type Bindings } from "./app";
import { modules } from "./modules";
import { createScheduledHandler } from "./schedule";

/** Hands a batch to the listed module that consumes its queue. */
async function queue(batch: MessageBatch<unknown>, env: Bindings) {
  const consume = modules.find((module) => module.queues?.[batch.queue])?.queues?.[batch.queue];
  if (!consume) throw new Error(`no consumer for queue ${batch.queue}`);
  await consume(batch, env);
}

/**
 * `workers-oauth-provider` wrapping the Hono app (ADR 0007), plus the queue consumers and the
 * scheduled work (PLT-015).
 */
export default Object.assign(createWorker(), { queue, scheduled: createScheduledHandler() });
