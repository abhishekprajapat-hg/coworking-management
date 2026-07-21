import { Types } from "mongoose";
import {
  AgreementState,
  InvoiceState,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
} from "@the-office-on-rent/shared";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import { AgreementModel, RentEscalationModel } from "../agreements/agreement.models.js";
import { InvoiceModel } from "../billing/billing.models.js";
import { ReservationModel } from "../commercial/commercial.models.js";
import { AuditEventModel } from "../security/security.models.js";
import { TenantCompanyModel } from "../tenants/tenant.models.js";
import { enqueueNotificationJob } from "./notification.queue.js";
import {
  DevelopmentLoggingProvider,
  sanitizeFailureReason,
  type NotificationProvider,
} from "./notification.providers.js";
import {
  NotificationAttemptModel,
  NotificationDeliveryModel,
  NotificationPreferenceModel,
  NotificationTemplateModel,
  ReminderScheduleModel,
  type NotificationDeliveryDocument,
} from "./notification.models.js";
import { renderTemplate } from "./template-renderer.js";

type RequestScope = {
  operatorId?: string;
  locationIds: string[];
  tenantId?: string;
};

type NotificationInput = {
  eventType: NotificationEventType;
  channel: NotificationChannel;
  tenantCompanyId?: string;
  userId?: string;
  recipient?: string;
  variables: Record<string, unknown>;
  scheduledFor?: Date;
  idempotencyKey: string;
  enqueue?: boolean;
};

const defaultTemplates: Array<{
  eventType: NotificationEventType;
  channel: NotificationChannel;
  subject: string;
  body: string;
}> = [
  {
    eventType: NotificationEventType.InvoiceIssued,
    channel: NotificationChannel.Email,
    subject: "Invoice {{invoiceNumber}} issued",
    body: "Your invoice {{invoiceNumber}} for INR {{amountDue}} is ready.",
  },
  {
    eventType: NotificationEventType.RentDueSoon,
    channel: NotificationChannel.InApp,
    subject: "Rent due soon",
    body: "Rent for {{companyName}} is due on {{dueDate}}.",
  },
  {
    eventType: NotificationEventType.RentDueToday,
    channel: NotificationChannel.InApp,
    subject: "Rent due today",
    body: "Rent is due today for {{companyName}}.",
  },
  {
    eventType: NotificationEventType.RentOverdue,
    channel: NotificationChannel.InApp,
    subject: "Rent overdue",
    body: "Invoice {{invoiceNumber}} is overdue.",
  },
  {
    eventType: NotificationEventType.KycActionRequired,
    channel: NotificationChannel.InApp,
    subject: "KYC action required",
    body: "{{companyName}} needs KYC attention.",
  },
  {
    eventType: NotificationEventType.AgreementExpiring,
    channel: NotificationChannel.InApp,
    subject: "Agreement expiring",
    body: "Agreement for {{companyName}} expires on {{endDate}}.",
  },
];

function requireOperator(scope: RequestScope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return new Types.ObjectId(scope.operatorId);
}

function maybeObjectId(value?: string) {
  return value ? new Types.ObjectId(value) : undefined;
}

function rupees(paise: number) {
  return (paise / 100).toFixed(2);
}

export function localDateKey(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function previewScheduledFor(targetAt: Date, offsetMinutes: number): Date {
  return new Date(targetAt.getTime() - offsetMinutes * 60_000);
}

function sanitizeDelivery(delivery: NotificationDeliveryDocument & { _id: Types.ObjectId }) {
  return {
    id: delivery._id.toString(),
    eventType: delivery.eventType,
    channel: delivery.channel,
    status: delivery.status,
    subject: delivery.subject,
    body: delivery.channel === NotificationChannel.InApp ? delivery.body : undefined,
    recipient: delivery.recipient ? "[configured]" : undefined,
    scheduledFor: delivery.scheduledFor,
    deliveredAt: delivery.deliveredAt,
    failedAt: delivery.failedAt,
    deadLetteredAt: delivery.deadLetteredAt,
    readAt: delivery.readAt,
    attemptCount: delivery.attemptCount,
    sanitizedFailureReason: delivery.sanitizedFailureReason,
    createdAt: delivery.createdAt,
  };
}

export async function seedDefaultNotificationTemplates(scope: RequestScope) {
  const operatorId = requireOperator(scope);
  await NotificationTemplateModel.bulkWrite(
    defaultTemplates.map((template) => ({
      updateOne: {
        filter: {
          operatorId,
          eventType: template.eventType,
          channel: template.channel,
          locale: "en-IN",
        },
        update: { $setOnInsert: { ...template, operatorId, enabled: true, locale: "en-IN" } },
        upsert: true,
      },
    })),
  );
  return listTemplates(scope);
}

export async function listTemplates(scope: RequestScope) {
  const operatorId = requireOperator(scope);
  return NotificationTemplateModel.find({ operatorId }).sort({ eventType: 1, channel: 1 }).lean();
}

export async function upsertTemplate(
  scope: RequestScope,
  input: {
    eventType: NotificationEventType;
    channel: NotificationChannel;
    subject: string;
    body: string;
    enabled?: boolean;
    locale?: string;
  },
) {
  const operatorId = requireOperator(scope);
  return NotificationTemplateModel.findOneAndUpdate(
    {
      operatorId,
      eventType: input.eventType,
      channel: input.channel,
      locale: input.locale ?? "en-IN",
    },
    {
      $set: {
        ...input,
        operatorId,
        locale: input.locale ?? "en-IN",
        enabled: input.enabled ?? true,
      },
    },
    { upsert: true, new: true },
  ).lean();
}

async function preferenceAllows(scope: RequestScope, input: NotificationInput) {
  if (!input.tenantCompanyId) return true;
  const preference = await NotificationPreferenceModel.findOne({
    operatorId: requireOperator(scope),
    tenantCompanyId: new Types.ObjectId(input.tenantCompanyId),
    eventType: input.eventType,
    channel: input.channel,
  }).lean();
  return preference?.enabled ?? true;
}

async function resolveTemplate(scope: RequestScope, input: NotificationInput) {
  const operatorId = requireOperator(scope);
  await seedDefaultNotificationTemplates(scope);
  const template = await NotificationTemplateModel.findOne({
    operatorId,
    eventType: input.eventType,
    channel: input.channel,
    enabled: true,
  }).lean();
  if (!template) throw ApiError.badRequest("Notification template is disabled or missing");
  return template;
}

export async function createNotification(
  scope: RequestScope,
  input: NotificationInput,
  env?: ApiEnv,
) {
  const operatorId = requireOperator(scope);
  const existing = await NotificationDeliveryModel.findOne({
    idempotencyKey: input.idempotencyKey,
  });
  if (existing) return sanitizeDelivery(existing);

  const allowed = await preferenceAllows(scope, input);
  const template = allowed ? await resolveTemplate(scope, input) : undefined;
  const now = new Date();
  const delivery = await NotificationDeliveryModel.create({
    operatorId,
    tenantCompanyId: maybeObjectId(input.tenantCompanyId),
    userId: maybeObjectId(input.userId),
    eventType: input.eventType,
    channel: input.channel,
    idempotencyKey: input.idempotencyKey,
    recipient: input.recipient,
    subject: template ? renderTemplate(template.subject, input.variables) : "Skipped notification",
    body: template
      ? renderTemplate(template.body, input.variables)
      : "Tenant preference disabled delivery.",
    variables: input.variables,
    status: allowed
      ? input.enqueue
        ? NotificationDeliveryStatus.Queued
        : NotificationDeliveryStatus.Pending
      : NotificationDeliveryStatus.Skipped,
    scheduledFor: input.scheduledFor ?? now,
    queuedAt: allowed && input.enqueue ? now : undefined,
    attemptCount: 0,
    maxAttempts: env?.NOTIFICATION_MAX_ATTEMPTS ?? 3,
  });

  await AuditEventModel.create({
    operatorId,
    actorUserId: maybeObjectId(input.userId),
    action: allowed ? "notification.created" : "notification.preference_skipped",
    metadata: {
      deliveryId: delivery._id.toString(),
      eventType: input.eventType,
      channel: input.channel,
    },
  });

  if (allowed && input.enqueue && env) {
    await enqueueNotificationJob(
      env,
      { deliveryId: delivery._id.toString() },
      input.idempotencyKey,
    );
  }
  return sanitizeDelivery(delivery);
}

function providerFor(channel: NotificationChannel, providers?: NotificationProvider[]) {
  return (
    providers?.find((provider) => provider.channel === channel) ??
    new DevelopmentLoggingProvider(channel)
  );
}

export async function processNotificationDelivery(
  deliveryId: string,
  providers?: NotificationProvider[],
) {
  const delivery = await NotificationDeliveryModel.findById(deliveryId);
  if (!delivery) throw ApiError.notFound("Notification delivery not found");
  if (
    delivery.status === NotificationDeliveryStatus.Delivered ||
    delivery.status === NotificationDeliveryStatus.Skipped
  ) {
    return sanitizeDelivery(delivery);
  }

  const attemptNumber = delivery.attemptCount + 1;
  const provider = providerFor(delivery.channel, providers);
  try {
    const result = await provider.send({
      channel: delivery.channel,
      recipient: delivery.recipient,
      subject: delivery.subject,
      body: delivery.body,
      idempotencyKey: delivery.idempotencyKey,
    });
    delivery.attemptCount = attemptNumber;
    delivery.providerName = result.providerName;
    delivery.providerMessageId = result.providerMessageId;
    if (result.accepted) {
      delivery.status = NotificationDeliveryStatus.Delivered;
      delivery.deliveredAt = new Date();
      delivery.sanitizedFailureReason = undefined;
    } else {
      throw new Error(result.failureReason ?? "Provider rejected notification");
    }
    await delivery.save();
    await NotificationAttemptModel.create({
      deliveryId: delivery._id,
      operatorId: delivery.operatorId,
      attemptNumber,
      status: delivery.status,
      providerName: result.providerName,
      providerResponse: result.response,
    });
  } catch (error) {
    const reason = sanitizeFailureReason(error instanceof Error ? error.message : error);
    delivery.attemptCount = attemptNumber;
    delivery.failedAt = new Date();
    delivery.sanitizedFailureReason = reason;
    delivery.status =
      attemptNumber >= delivery.maxAttempts
        ? NotificationDeliveryStatus.DeadLetter
        : NotificationDeliveryStatus.Failed;
    delivery.deadLetteredAt =
      delivery.status === NotificationDeliveryStatus.DeadLetter ? new Date() : undefined;
    delivery.nextAttemptAt =
      delivery.status === NotificationDeliveryStatus.Failed
        ? new Date(Date.now() + 30_000 * attemptNumber)
        : undefined;
    await delivery.save();
    await NotificationAttemptModel.create({
      deliveryId: delivery._id,
      operatorId: delivery.operatorId,
      attemptNumber,
      status: delivery.status,
      providerName: provider.channel,
      providerResponse: {},
      sanitizedFailureReason: reason,
    });
  }

  return sanitizeDelivery(delivery);
}

export async function listAdminNotificationLog(scope: RequestScope) {
  const operatorId = requireOperator(scope);
  const deliveries = await NotificationDeliveryModel.find({ operatorId })
    .sort({ createdAt: -1 })
    .limit(100);
  return deliveries.map((delivery) => sanitizeDelivery(delivery));
}

export async function listTenantInAppNotifications(scope: RequestScope) {
  const operatorId = requireOperator(scope);
  if (!scope.tenantId) throw ApiError.forbidden("Tenant scope is required");
  const deliveries = await NotificationDeliveryModel.find({
    operatorId,
    tenantCompanyId: new Types.ObjectId(scope.tenantId),
    channel: NotificationChannel.InApp,
  })
    .sort({ createdAt: -1 })
    .limit(50);
  return deliveries.map((delivery) => sanitizeDelivery(delivery));
}

export async function markTenantNotificationRead(scope: RequestScope, deliveryId: string) {
  const operatorId = requireOperator(scope);
  if (!scope.tenantId) throw ApiError.forbidden("Tenant scope is required");
  const delivery = await NotificationDeliveryModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(deliveryId),
      operatorId,
      tenantCompanyId: new Types.ObjectId(scope.tenantId),
      channel: NotificationChannel.InApp,
    },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!delivery) throw ApiError.notFound("Notification not found");
  return sanitizeDelivery(delivery);
}

export async function setTenantNotificationPreference(
  scope: RequestScope,
  input: {
    tenantCompanyId: string;
    eventType: NotificationEventType;
    channel: NotificationChannel;
    enabled: boolean;
  },
) {
  const operatorId = requireOperator(scope);
  if (scope.tenantId && input.tenantCompanyId !== scope.tenantId) {
    throw ApiError.forbidden("Tenant preference is outside the authenticated tenant scope");
  }
  return NotificationPreferenceModel.findOneAndUpdate(
    {
      operatorId,
      tenantCompanyId: new Types.ObjectId(input.tenantCompanyId),
      eventType: input.eventType,
      channel: input.channel,
    },
    { $set: { enabled: input.enabled } },
    { upsert: true, new: true },
  ).lean();
}

export async function createReminderSchedule(
  scope: RequestScope,
  input: {
    eventType: NotificationEventType;
    channel: NotificationChannel;
    offsetMinutes: number;
    timezone: string;
    active?: boolean;
    description?: string;
  },
) {
  const operatorId = requireOperator(scope);
  return ReminderScheduleModel.findOneAndUpdate(
    {
      operatorId,
      eventType: input.eventType,
      channel: input.channel,
      timezone: input.timezone,
      offsetMinutes: input.offsetMinutes,
    },
    { $set: { ...input, active: input.active ?? true } },
    { new: true, upsert: true },
  ).lean();
}

export function reminderPreview(input: {
  targetAt: Date;
  offsetMinutes: number;
  timezone: string;
}) {
  const scheduledFor = previewScheduledFor(input.targetAt, input.offsetMinutes);
  return {
    scheduledFor,
    targetLocalDate: localDateKey(input.targetAt, input.timezone),
    scheduledLocalDate: localDateKey(scheduledFor, input.timezone),
  };
}

export async function manualRetryNotification(scope: RequestScope, deliveryId: string) {
  const operatorId = requireOperator(scope);
  const delivery = await NotificationDeliveryModel.findOne({
    _id: new Types.ObjectId(deliveryId),
    operatorId,
  });
  if (!delivery) throw ApiError.notFound("Notification delivery not found");
  if (
    delivery.status !== NotificationDeliveryStatus.Failed &&
    delivery.status !== NotificationDeliveryStatus.DeadLetter
  ) {
    throw ApiError.badRequest("Only failed or dead-lettered deliveries can be retried");
  }
  delivery.status = NotificationDeliveryStatus.Pending;
  delivery.nextAttemptAt = undefined;
  delivery.deadLetteredAt = undefined;
  await delivery.save();
  return processNotificationDelivery(delivery._id.toString());
}

async function companyName(tenantCompanyId: Types.ObjectId) {
  const tenant = await TenantCompanyModel.findById(tenantCompanyId).lean();
  return tenant?.displayName ?? "Tenant";
}

export async function runDueReminderScan(scope: RequestScope, now = new Date()) {
  const operatorId = requireOperator(scope);
  const todayKey = localDateKey(now, "Asia/Kolkata");
  const created = [];
  const invoices = await InvoiceModel.find({
    operatorId,
    state: { $in: [InvoiceState.Issued, InvoiceState.PartiallyPaid, InvoiceState.Overdue] },
    amountDuePaise: { $gt: 0 },
  }).lean();

  for (const invoice of invoices) {
    const dueKey = localDateKey(invoice.dueDate, "Asia/Kolkata");
    const eventType =
      dueKey === todayKey
        ? NotificationEventType.RentDueToday
        : invoice.dueDate.getTime() < now.getTime()
          ? NotificationEventType.RentOverdue
          : undefined;
    if (!eventType) continue;
    created.push(
      await createNotification(scope, {
        eventType,
        channel: NotificationChannel.InApp,
        tenantCompanyId: invoice.tenantCompanyId.toString(),
        variables: {
          companyName: await companyName(invoice.tenantCompanyId),
          invoiceNumber: invoice.invoiceNumber,
          dueDate: dueKey,
          amountDue: rupees(invoice.amountDuePaise),
        },
        idempotencyKey: `${operatorId}:${eventType}:${invoice._id.toString()}:${todayKey}`,
      }),
    );
  }

  const agreements = await AgreementModel.find({
    operatorId,
    state: { $in: [AgreementState.Active, AgreementState.Expiring] },
    endDate: { $gte: now, $lte: new Date(now.getTime() + 30 * 86_400_000) },
  }).lean();
  for (const agreement of agreements) {
    created.push(
      await createNotification(scope, {
        eventType: NotificationEventType.AgreementExpiring,
        channel: NotificationChannel.InApp,
        tenantCompanyId: agreement.tenantCompanyId.toString(),
        variables: {
          companyName: await companyName(agreement.tenantCompanyId),
          endDate: localDateKey(agreement.endDate, "Asia/Kolkata"),
        },
        idempotencyKey: `${operatorId}:${NotificationEventType.AgreementExpiring}:${agreement._id.toString()}:${todayKey}`,
      }),
    );
  }

  await ReservationModel.find({ operatorId, expiresAt: { $gte: now } })
    .limit(1)
    .lean();
  await RentEscalationModel.find({ operatorId, status: "SCHEDULED" }).limit(1).lean();
  return { scannedAt: now, createdCount: created.length, deliveries: created };
}
