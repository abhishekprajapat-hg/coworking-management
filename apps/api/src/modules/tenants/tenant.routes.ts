import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  archiveMemberController,
  archiveTenantController,
  createMemberController,
  createTenantController,
  csvPreviewController,
  getTenantController,
  inviteContactController,
  inviteMemberController,
  listTenantsController,
  updateMemberController,
  updateTenantController,
} from "./tenant.controller.js";

export function createTenantRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);
  router.get("/tenants", requirePermission(Permission.TenantsRead), listTenantsController);
  router.post("/tenants", requirePermission(Permission.TenantsWrite), createTenantController);
  router.post(
    "/tenants/csv-preview",
    requirePermission(Permission.TenantsWrite),
    csvPreviewController,
  );
  router.get(
    "/tenants/:tenantCompanyId",
    requirePermission(Permission.TenantsRead),
    getTenantController,
  );
  router.patch(
    "/tenants/:tenantCompanyId",
    requirePermission(Permission.TenantsWrite),
    updateTenantController,
  );
  router.post(
    "/tenants/:tenantCompanyId/archive",
    requirePermission(Permission.TenantsArchive),
    archiveTenantController,
  );
  router.post(
    "/tenants/:tenantCompanyId/invite-contact",
    requirePermission(Permission.TenantsWrite),
    inviteContactController(env),
  );
  router.post(
    "/tenants/:tenantCompanyId/members",
    requirePermission(Permission.TenantMembersWrite),
    createMemberController,
  );
  router.patch(
    "/tenants/:tenantCompanyId/members/:memberId",
    requirePermission(Permission.TenantMembersWrite),
    updateMemberController,
  );
  router.post(
    "/tenants/:tenantCompanyId/members/:memberId/archive",
    requirePermission(Permission.TenantMembersArchive),
    archiveMemberController,
  );
  router.post(
    "/tenants/:tenantCompanyId/members/:memberId/invite",
    requirePermission(Permission.TenantMembersWrite),
    inviteMemberController(env),
  );
  return router;
}
