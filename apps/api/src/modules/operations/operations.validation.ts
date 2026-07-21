import { z } from "zod";
import {
  AnnouncementAudience,
  MeetingBookingStatus,
  TicketPriority,
  TicketStatus,
  VisitorApprovalStatus,
} from "@the-office-on-rent/shared";

const attachmentSchema = z.object({
  originalFileName: z.string().min(1),
  storageKey: z.string().optional(),
  mimeType: z.string().min(1),
  fileSizeBytes: z.number().int().positive(),
});

export const ticketCreateSchema = z.object({
  tenantCompanyId: z.string().optional(),
  locationId: z.string().optional(),
  category: z.string().min(1),
  priority: z.nativeEnum(TicketPriority).default(TicketPriority.Medium),
  title: z.string().min(1),
  description: z.string().min(1),
  attachments: z.array(attachmentSchema).default([]),
});

export const ticketStatusSchema = z.object({
  status: z.nativeEnum(TicketStatus),
  resolutionSummary: z.string().optional(),
});

export const ticketAssignSchema = z.object({
  assignedStaffUserId: z.string().min(1),
});

export const ticketCommentSchema = z.object({
  body: z.string().min(1),
  attachments: z.array(attachmentSchema).default([]),
});

export const ticketInternalNoteSchema = z.object({
  body: z.string().min(1),
});

export const visitorCreateSchema = z.object({
  tenantCompanyId: z.string().optional(),
  locationId: z.string().min(1),
  hostTenantMemberId: z.string().optional(),
  hostEmployeeName: z.string().min(1),
  visitStartAt: z.coerce.date(),
  visitEndAt: z.coerce.date().optional(),
  visitorName: z.string().min(1),
  visitorEmail: z.string().email().optional(),
  visitorPhone: z.string().optional(),
  purpose: z.string().min(1),
});

export const visitorStatusSchema = z.object({
  approvalStatus: z.nativeEnum(VisitorApprovalStatus).optional(),
  receptionNotes: z.string().optional(),
});

export const visitorCheckSchema = z.object({
  at: z.coerce.date().optional(),
  receptionNotes: z.string().optional(),
});

export const meetingRoomSchema = z.object({
  locationId: z.string().min(1),
  name: z.string().min(1),
  code: z.string().min(1),
  capacity: z.number().int().positive(),
  amenityIds: z.array(z.string()).default([]),
  hourlyPricePaise: z.number().int().min(0),
  approvalRequired: z.boolean().default(true),
  active: z.boolean().default(true),
});

export const meetingBookingSchema = z.object({
  tenantCompanyId: z.string().optional(),
  meetingRoomId: z.string().min(1),
  title: z.string().min(1),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  attendeeCount: z.number().int().positive(),
  billable: z.boolean().default(false),
});

export const meetingBookingStatusSchema = z.object({
  status: z.nativeEnum(MeetingBookingStatus),
  cancellationReason: z.string().optional(),
});

export const announcementSchema = z.object({
  audience: z.nativeEnum(AnnouncementAudience),
  locationId: z.string().optional(),
  tenantCompanyId: z.string().optional(),
  title: z.string().min(1),
  body: z.string().min(1),
  visibleFrom: z.coerce.date(),
  visibleUntil: z.coerce.date().optional(),
  published: z.boolean().default(true),
});
