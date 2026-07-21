import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import { auditController, reportController, reportCsvController } from "./governance.controller.js";

export function createGovernanceRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get("/reports", requirePermission(Permission.ReportsRead), reportController);
  router.get("/reports.csv", requirePermission(Permission.ReportsRead), reportCsvController);
  router.get("/audit-events", requirePermission(Permission.AuditRead), auditController);

  return router;
}
