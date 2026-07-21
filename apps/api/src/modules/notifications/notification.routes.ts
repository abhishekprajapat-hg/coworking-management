import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  adminNotificationLogController,
  createReminderScheduleController,
  listTemplatesController,
  manualRetryController,
  markReadController,
  reminderPreviewController,
  runDueReminderController,
  setPreferenceController,
  tenantNotificationsController,
  testSendController,
  upsertTemplateController,
} from "./notification.controller.js";

export function createNotificationRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get(
    "/notifications/admin/log",
    requirePermission(Permission.NotificationsRead),
    adminNotificationLogController,
  );
  router.get(
    "/notifications/templates",
    requirePermission(Permission.NotificationsRead),
    listTemplatesController,
  );
  router.post(
    "/notifications/templates",
    requirePermission(Permission.NotificationsWrite),
    upsertTemplateController,
  );
  router.post(
    "/notifications/preferences",
    requirePermission(Permission.NotificationsWrite),
    setPreferenceController,
  );
  router.post(
    "/notifications/reminder-schedules",
    requirePermission(Permission.NotificationsWrite),
    createReminderScheduleController,
  );
  router.post(
    "/notifications/reminders/preview",
    requirePermission(Permission.NotificationsRead),
    reminderPreviewController,
  );
  router.post(
    "/notifications/test-send",
    requirePermission(Permission.NotificationsWrite),
    testSendController(env),
  );
  router.post(
    "/notifications/reminders/run-due",
    requirePermission(Permission.NotificationsWrite),
    runDueReminderController,
  );
  router.post(
    "/notifications/:deliveryId/retry",
    requirePermission(Permission.NotificationsRetry),
    manualRetryController,
  );
  router.get(
    "/notifications/in-app",
    requirePermission(Permission.NotificationsRead),
    tenantNotificationsController,
  );
  router.post(
    "/notifications/:deliveryId/read",
    requirePermission(Permission.NotificationsRead),
    markReadController,
  );

  return router;
}
