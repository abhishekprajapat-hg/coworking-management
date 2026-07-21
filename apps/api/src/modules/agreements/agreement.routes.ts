import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  activateAgreementController,
  checklistController,
  createAgreementController,
  getAgreementController,
  listAgreementsController,
  prerequisiteConfigController,
  renewAgreementController,
  terminateAgreementController,
  transitionAgreementController,
  uploadSignedDocumentController,
} from "./agreement.controller.js";

export function createAgreementRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get("/agreements", requirePermission(Permission.AgreementsRead), listAgreementsController);
  router.post(
    "/agreements",
    requirePermission(Permission.AgreementsWrite),
    createAgreementController,
  );
  router.post(
    "/agreements/prerequisites",
    requirePermission(Permission.AgreementsActivate),
    prerequisiteConfigController,
  );
  router.get(
    "/agreements/:agreementId",
    requirePermission(Permission.AgreementsRead),
    getAgreementController,
  );
  router.post(
    "/agreements/:agreementId/transition",
    requirePermission(Permission.AgreementsWrite),
    transitionAgreementController,
  );
  router.post(
    "/agreements/:agreementId/signed-document",
    requirePermission(Permission.AgreementsSign),
    uploadSignedDocumentController,
  );
  router.post(
    "/agreements/:agreementId/activate",
    requirePermission(Permission.AgreementsActivate),
    activateAgreementController,
  );
  router.post(
    "/agreements/:agreementId/move-in-checklist",
    requirePermission(Permission.AgreementsActivate),
    checklistController("MOVE_IN"),
  );
  router.post(
    "/agreements/:agreementId/move-out-checklist",
    requirePermission(Permission.AgreementsActivate),
    checklistController("MOVE_OUT"),
  );
  router.post(
    "/agreements/:agreementId/renew",
    requirePermission(Permission.AgreementsWrite),
    renewAgreementController,
  );
  router.post(
    "/agreements/:agreementId/terminate",
    requirePermission(Permission.AgreementsActivate),
    terminateAgreementController,
  );

  return router;
}
