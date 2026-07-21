import { z } from "zod";
import { NotificationChannel, NotificationEventType } from "@the-office-on-rent/shared";

export const templateSchema = z.object({
  eventType: z.nativeEnum(NotificationEventType),
  channel: z.nativeEnum(NotificationChannel),
  subject: z.string().min(1),
  body: z.string().min(1),
  enabled: z.boolean().optional(),
  locale: z.string().min(2).optional(),
});

export const preferenceSchema = z.object({
  tenantCompanyId: z.string().min(1),
  eventType: z.nativeEnum(NotificationEventType),
  channel: z.nativeEnum(NotificationChannel),
  enabled: z.boolean(),
});

export const reminderScheduleSchema = z.object({
  eventType: z.nativeEnum(NotificationEventType),
  channel: z.nativeEnum(NotificationChannel),
  offsetMinutes: z.number().int(),
  timezone: z.string().min(1),
  active: z.boolean().optional(),
  description: z.string().optional(),
});

export const reminderPreviewSchema = z.object({
  targetAt: z.coerce.date(),
  offsetMinutes: z.number().int(),
  timezone: z.string().min(1),
});

export const testSendSchema = z.object({
  eventType: z.nativeEnum(NotificationEventType),
  channel: z.nativeEnum(NotificationChannel),
  tenantCompanyId: z.string().optional(),
  recipient: z.string().optional(),
  variables: z.record(z.unknown()).default({}),
});

export const dueRunSchema = z.object({
  now: z.coerce.date().optional(),
});
