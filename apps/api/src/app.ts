import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import type { ApiEnv } from "./config/env.js";
import { createAgreementRouter } from "./modules/agreements/agreement.routes.js";
import { createBillingRouter } from "./modules/billing/billing.routes.js";
import { createCommercialRouter } from "./modules/commercial/commercial.routes.js";
import { createGovernanceRouter } from "./modules/governance/governance.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { createInventoryRouter } from "./modules/inventory/inventory.routes.js";
import { createKycRouter } from "./modules/kyc/kyc.routes.js";
import { createNotificationRouter } from "./modules/notifications/notification.routes.js";
import { createOperationsRouter } from "./modules/operations/operations.routes.js";
import { createTenantPortalRouter } from "./modules/portal/portal.routes.js";
import { createAuthRouter } from "./modules/security/auth.routes.js";
import { createTenantRouter } from "./modules/tenants/tenant.routes.js";
import { errorHandler } from "./http/middleware/error-handler.js";
import { notFoundHandler } from "./http/middleware/not-found.js";
import { requestContext } from "./http/middleware/request-context.js";

type CreateAppOptions = {
  env: ApiEnv;
  logger: Logger;
};

export function createApp({ env, logger }: CreateAppOptions): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestContext);
  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));

  app.use(healthRouter);
  app.use("/api", healthRouter);
  app.use("/api", createAuthRouter(env));
  app.use("/api", createInventoryRouter(env));
  app.use("/api", createTenantRouter(env));
  app.use("/api", createKycRouter(env));
  app.use("/api", createCommercialRouter(env));
  app.use("/api", createAgreementRouter(env));
  app.use("/api", createBillingRouter(env));
  app.use("/api", createNotificationRouter(env));
  app.use("/api", createOperationsRouter(env));
  app.use("/api", createGovernanceRouter(env));
  app.use("/api", createTenantPortalRouter(env));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
