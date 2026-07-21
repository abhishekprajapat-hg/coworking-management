import { Queue, Worker, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import type { ApiEnv } from "../../config/env.js";

export const notificationQueueName = "notifications";

export type NotificationJobPayload = {
  deliveryId: string;
};

let connection: Redis | undefined;
let queue: Queue<NotificationJobPayload> | undefined;

function redisConnection(env: ApiEnv) {
  connection ??= new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  return connection;
}

export function notificationQueue(env: ApiEnv) {
  queue ??= new Queue<NotificationJobPayload>(notificationQueueName, {
    connection: redisConnection(env),
  });
  return queue;
}

export async function enqueueNotificationJob(
  env: ApiEnv,
  payload: NotificationJobPayload,
  idempotencyKey: string,
) {
  const options: JobsOptions = {
    jobId: idempotencyKey,
    attempts: env.NOTIFICATION_MAX_ATTEMPTS,
    backoff: { type: "exponential", delay: env.NOTIFICATION_RETRY_BACKOFF_MS },
    removeOnComplete: { age: 86_400, count: 1_000 },
    removeOnFail: false,
  };
  return notificationQueue(env).add("deliver", payload, options);
}

export function createNotificationWorker(
  env: ApiEnv,
  processor: (payload: NotificationJobPayload) => Promise<void>,
) {
  return new Worker<NotificationJobPayload>(
    notificationQueueName,
    async (job) => processor(job.data),
    {
      connection: redisConnection(env),
      concurrency: env.NOTIFICATION_WORKER_CONCURRENCY,
    },
  );
}
