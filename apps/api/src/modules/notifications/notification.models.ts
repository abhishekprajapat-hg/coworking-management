import { Schema, model, type Types } from "mongoose";
import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
} from "@the-office-on-rent/shared";

export type NotificationTemplateDocument = {
  operatorId: Types.ObjectId;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  subject: string;
  body: string;
  enabled: boolean;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
};

export type NotificationPreferenceDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type NotificationDeliveryDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  userId?: Types.ObjectId;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  idempotencyKey: string;
  recipient?: string;
  subject: string;
  body: string;
  variables: Record<string, unknown>;
  status: NotificationDeliveryStatus;
  scheduledFor: Date;
  queuedAt?: Date;
  deliveredAt?: Date;
  failedAt?: Date;
  deadLetteredAt?: Date;
  readAt?: Date;
  providerName?: string;
  providerMessageId?: string;
  sanitizedFailureReason?: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type NotificationAttemptDocument = {
  deliveryId: Types.ObjectId;
  operatorId: Types.ObjectId;
  attemptNumber: number;
  status: NotificationDeliveryStatus;
  providerName: string;
  providerResponse: Record<string, unknown>;
  sanitizedFailureReason?: string;
  createdAt: Date;
};

export type ReminderScheduleDocument = {
  operatorId: Types.ObjectId;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  offsetMinutes: number;
  timezone: string;
  active: boolean;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const templateSchema = new Schema<NotificationTemplateDocument>(
  {
    operatorId: objectId,
    eventType: { type: String, enum: Object.values(NotificationEventType), required: true },
    channel: { type: String, enum: Object.values(NotificationChannel), required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    enabled: { type: Boolean, required: true, default: true },
    locale: { type: String, required: true, default: "en-IN" },
  },
  { timestamps: true },
);
templateSchema.index({ operatorId: 1, eventType: 1, channel: 1, locale: 1 }, { unique: true });

const preferenceSchema = new Schema<NotificationPreferenceDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    eventType: { type: String, enum: Object.values(NotificationEventType), required: true },
    channel: { type: String, enum: Object.values(NotificationChannel), required: true },
    enabled: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
preferenceSchema.index(
  { operatorId: 1, tenantCompanyId: 1, eventType: 1, channel: 1 },
  { unique: true },
);

const deliverySchema = new Schema<NotificationDeliveryDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany", index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    eventType: { type: String, enum: Object.values(NotificationEventType), required: true },
    channel: { type: String, enum: Object.values(NotificationChannel), required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    recipient: { type: String },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    variables: { type: Schema.Types.Mixed, required: true, default: {} },
    status: { type: String, enum: Object.values(NotificationDeliveryStatus), required: true },
    scheduledFor: { type: Date, required: true, default: Date.now },
    queuedAt: { type: Date },
    deliveredAt: { type: Date },
    failedAt: { type: Date },
    deadLetteredAt: { type: Date },
    readAt: { type: Date },
    providerName: { type: String },
    providerMessageId: { type: String },
    sanitizedFailureReason: { type: String },
    attemptCount: { type: Number, required: true, default: 0 },
    maxAttempts: { type: Number, required: true, default: 3 },
    nextAttemptAt: { type: Date },
  },
  { timestamps: true },
);
deliverySchema.index({ operatorId: 1, tenantCompanyId: 1, createdAt: -1 });
deliverySchema.index({ status: 1, scheduledFor: 1 });

const attemptSchema = new Schema<NotificationAttemptDocument>({
  deliveryId: objectId,
  operatorId: objectId,
  attemptNumber: { type: Number, required: true },
  status: { type: String, enum: Object.values(NotificationDeliveryStatus), required: true },
  providerName: { type: String, required: true },
  providerResponse: { type: Schema.Types.Mixed, required: true, default: {} },
  sanitizedFailureReason: { type: String },
  createdAt: { type: Date, required: true, default: Date.now },
});
attemptSchema.index({ deliveryId: 1, attemptNumber: 1 }, { unique: true });

const reminderScheduleSchema = new Schema<ReminderScheduleDocument>(
  {
    operatorId: objectId,
    eventType: { type: String, enum: Object.values(NotificationEventType), required: true },
    channel: { type: String, enum: Object.values(NotificationChannel), required: true },
    offsetMinutes: { type: Number, required: true },
    timezone: { type: String, required: true, default: "Asia/Kolkata" },
    active: { type: Boolean, required: true, default: true },
    description: { type: String },
  },
  { timestamps: true },
);
reminderScheduleSchema.index({ operatorId: 1, eventType: 1, channel: 1, active: 1 });

export const NotificationTemplateModel = model<NotificationTemplateDocument>(
  "NotificationTemplate",
  templateSchema,
);
export const NotificationPreferenceModel = model<NotificationPreferenceDocument>(
  "NotificationPreference",
  preferenceSchema,
);
export const NotificationDeliveryModel = model<NotificationDeliveryDocument>(
  "NotificationDelivery",
  deliverySchema,
);
export const NotificationAttemptModel = model<NotificationAttemptDocument>(
  "NotificationAttempt",
  attemptSchema,
);
export const ReminderScheduleModel = model<ReminderScheduleDocument>(
  "ReminderSchedule",
  reminderScheduleSchema,
);
