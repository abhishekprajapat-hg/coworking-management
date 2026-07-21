import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import {
  dueRunSchema,
  preferenceSchema,
  reminderPreviewSchema,
  reminderScheduleSchema,
  templateSchema,
  testSendSchema,
} from "./notification.validation.js";
import {
  createNotification,
  createReminderSchedule,
  listAdminNotificationLog,
  listTemplates,
  listTenantInAppNotifications,
  manualRetryNotification,
  markTenantNotificationRead,
  reminderPreview,
  runDueReminderScan,
  seedDefaultNotificationTemplates,
  setTenantNotificationPreference,
  upsertTemplate,
} from "./notification.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const adminNotificationLogController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAdminNotificationLog(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const listTemplatesController: RequestHandler = async (request, response, next) => {
  try {
    await seedDefaultNotificationTemplates(scope(request));
    response.json(ok(await listTemplates(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const upsertTemplateController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await upsertTemplate(scope(request), templateSchema.parse(request.body))));
  } catch (error) {
    next(error);
  }
};

export const setPreferenceController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await setTenantNotificationPreference(scope(request), preferenceSchema.parse(request.body)),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const createReminderScheduleController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createReminderSchedule(scope(request), reminderScheduleSchema.parse(request.body)),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const reminderPreviewController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(reminderPreview(reminderPreviewSchema.parse(request.body))));
  } catch (error) {
    next(error);
  }
};

export function testSendController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      const input = testSendSchema.parse(request.body);
      response.status(201).json(
        ok(
          await createNotification(
            scope(request),
            {
              ...input,
              variables: input.variables,
              idempotencyKey: `test:${request.auth?.userId}:${input.eventType}:${input.channel}:${Date.now()}`,
              userId: request.auth?.userId,
              enqueue: true,
            },
            env,
          ),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}

export const tenantNotificationsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listTenantInAppNotifications(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const markReadController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await markTenantNotificationRead(scope(request), param(request.params["deliveryId"]))),
    );
  } catch (error) {
    next(error);
  }
};

export const manualRetryController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await manualRetryNotification(scope(request), param(request.params["deliveryId"]))),
    );
  } catch (error) {
    next(error);
  }
};

export const runDueReminderController: RequestHandler = async (request, response, next) => {
  try {
    const input = dueRunSchema.parse(request.body);
    response.json(ok(await runDueReminderScan(scope(request), input.now ?? new Date())));
  } catch (error) {
    next(error);
  }
};
