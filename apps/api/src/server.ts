import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { loadEnv } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { syncSystemRbac } from "./modules/security/rbac.service.js";
import { createApp } from "./app.js";

const env = loadEnv();
const logger = createLogger(env);
const app = createApp({ env, logger });

try {
  await connectDatabase(env.MONGODB_URI, logger);
  await syncSystemRbac();

  const server = app.listen(env.API_PORT, env.API_HOST, () => {
    logger.info({ host: env.API_HOST, port: env.API_PORT }, "The Office on Rent API is listening");
  });

  const shutdown = (signal: NodeJS.Signals) => {
    logger.info({ signal }, "Graceful shutdown started");
    server.close(() => {
      void disconnectDatabase().finally(() => {
        logger.info("Graceful shutdown completed");
        process.exit(0);
      });
    });
    setTimeout(() => {
      logger.error({ signal }, "Graceful shutdown timed out");
      process.exit(1);
    }, env.GRACEFUL_SHUTDOWN_TIMEOUT_MS).unref();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} catch (error) {
  logger.fatal({ error }, "API startup failed");
  process.exit(1);
}
