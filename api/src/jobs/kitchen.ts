import type { QueueConsumer } from "../modules";
import { failureReason, resizePhoto } from "../services/kitchen";

/** The kitchen's background jobs (ADR 0018). They only call the kitchen service. */

const resize: QueueConsumer = async (batch, env) => {
  for (const message of batch.messages) {
    try {
      await resizePhoto(env.FILES, env.IMAGES, message.body);
      message.ack();
    } catch (error) {
      console.error(`photo resize failed: ${failureReason(error)}`);
      message.retry();
    }
  }
};

export const kitchenQueues = { "command-center-photo-resize": resize };
