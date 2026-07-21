import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  checklistController,
  configureKycControllers,
  downloadController,
  downloadTokenController,
  listRequirementsController,
  reviewQueueController,
  transitionController,
  uploadController,
  upsertRequirementController,
} from "./kyc.controller.js";

export function createKycRouter(env: ApiEnv): ExpressRouter {
  configureKycControllers(env);
  const router = Router();
  router.use(authenticate(env), operatorScope);
  router.get(
    "/kyc/requirements",
    requirePermission(Permission.KycRead),
    listRequirementsController,
  );
  router.post(
    "/kyc/requirements",
    requirePermission(Permission.KycReview),
    upsertRequirementController,
  );
  router.get("/kyc/review-queue", requirePermission(Permission.KycReview), reviewQueueController);
  router.get(
    "/tenants/:tenantCompanyId/kyc",
    requirePermission(Permission.KycRead),
    checklistController,
  );
  router.post(
    "/tenants/:tenantCompanyId/kyc/upload",
    requirePermission(Permission.DocumentsWrite),
    uploadController,
  );
  router.post(
    "/tenants/:tenantCompanyId/kyc/transition",
    requirePermission(Permission.KycReview),
    transitionController,
  );
  router.post(
    "/tenants/:tenantCompanyId/documents/:documentId/download-token",
    requirePermission(Permission.DocumentsRead),
    downloadTokenController,
  );
  router.get(
    "/documents/download/:token",
    requirePermission(Permission.DocumentsRead),
    downloadController,
  );
  return router;
}
