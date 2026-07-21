import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import rateLimit from "express-rate-limit";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import {
  denyTenantAdminSurfaces,
  locationScope,
  operatorScope,
} from "../../http/middleware/scope.js";
import {
  activateInvitationController,
  adminSummaryController,
  changePasswordController,
  createInvitationController,
  forgotPasswordController,
  listSessionsController,
  loginController,
  logoutController,
  refreshController,
  resetPasswordController,
  revokeSessionController,
  scopedResourceProbeController,
} from "./auth.controller.js";

export function createAuthRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  const loginLimiter = rateLimit({
    windowMs: 60_000,
    limit: env.NODE_ENV === "test" ? 1_000 : Math.max(env.LOGIN_MAX_ATTEMPTS * 2, 10),
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.post("/auth/login", loginLimiter, loginController(env));
  router.post("/auth/refresh", refreshController(env));
  router.post("/auth/forgot-password", forgotPasswordController(env));
  router.post("/auth/reset-password", resetPasswordController);
  router.post("/auth/invitations/activate", activateInvitationController);

  router.post("/auth/logout", authenticate(env), logoutController(env));
  router.post("/auth/change-password", authenticate(env), changePasswordController);
  router.get("/auth/sessions", authenticate(env), listSessionsController);
  router.post(
    "/auth/sessions/:sessionId/revoke",
    authenticate(env),
    requirePermission(Permission.SessionsRevoke),
    revokeSessionController,
  );

  router.post(
    "/admin/invitations",
    authenticate(env),
    operatorScope,
    denyTenantAdminSurfaces,
    requirePermission(Permission.UsersWrite),
    createInvitationController(env),
  );
  router.get(
    "/admin/security",
    authenticate(env),
    operatorScope,
    denyTenantAdminSurfaces,
    requirePermission(Permission.SecurityManage),
    adminSummaryController,
  );
  router.get(
    "/operators/:operatorId/locations/:locationId/probe",
    authenticate(env),
    operatorScope,
    locationScope,
    requirePermission(Permission.LocationsRead),
    scopedResourceProbeController,
  );

  return router;
}
