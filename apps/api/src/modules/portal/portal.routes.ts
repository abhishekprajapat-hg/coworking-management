import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  notificationPreferencesController,
  notificationPreferencesUpdateController,
  tenantPortalAdditionalSpaceController,
  tenantPortalCompanyUpdateController,
  tenantPortalDashboardController,
  tenantPortalMemberCreateController,
  tenantPortalMemberUpdateController,
  tenantPortalMoveOutController,
  tenantPortalPaymentReferenceController,
  tenantPortalSeatAssignmentController,
} from "./portal.controller.js";

export function createTenantPortalRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get(
    "/tenant-portal/dashboard",
    requirePermission(Permission.TenantPortalRead),
    tenantPortalDashboardController,
  );
  router.get(
    "/tenant-portal/notification-preferences",
    requirePermission(Permission.TenantPortalRead),
    notificationPreferencesController,
  );
  router.patch(
    "/tenant-portal/notification-preferences",
    requirePermission(Permission.TenantPortalRead),
    notificationPreferencesUpdateController,
  );
  router.patch(
    "/tenant-portal/company",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalCompanyUpdateController,
  );
  router.post(
    "/tenant-portal/members",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalMemberCreateController,
  );
  router.patch(
    "/tenant-portal/members/:memberId",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalMemberUpdateController,
  );
  router.post(
    "/tenant-portal/seat-assignments",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalSeatAssignmentController,
  );
  router.post(
    "/tenant-portal/payment-references",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalPaymentReferenceController,
  );
  router.post(
    "/tenant-portal/requests/additional-space",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalAdditionalSpaceController,
  );
  router.post(
    "/tenant-portal/requests/move-out",
    requirePermission(Permission.TenantPortalWrite),
    tenantPortalMoveOutController,
  );

  return router;
}
