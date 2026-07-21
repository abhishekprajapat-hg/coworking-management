import { connectDatabase } from "../config/database.js";
import { loadEnv } from "../config/env.js";
import { createLogger } from "../config/logger.js";
import { createNotificationWorker } from "../modules/notifications/notification.queue.js";
import { processNotificationDelivery } from "../modules/notifications/notification.service.js";

const env = loadEnv();
const logger = createLogger(env);

try {
  await connectDatabase(env.MONGODB_URI, logger);
  const worker = createNotificationWorker(env, async ({ deliveryId }) => {
    await processNotificationDelivery(deliveryId);
  });

  worker.on("completed", (job) => {
    logger.info({ jobId: job.id, deliveryId: job.data.deliveryId }, "Notification job completed");
  });
  worker.on("failed", (job, error) => {
    logger.warn(
      { jobId: job?.id, deliveryId: job?.data.deliveryId, error },
      "Notification job failed",
    );
  });

  logger.info("Notification worker is listening");
} catch (error) {
  logger.fatal({ error }, "Notification worker startup failed");
  process.exit(1);
}
