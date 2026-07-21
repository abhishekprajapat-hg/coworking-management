import type { Request } from "express";
import { Types } from "mongoose";
import {
  AnnouncementAudience,
  MeetingBookingStatus,
  NotificationChannel,
  NotificationEventType,
  TicketStatus,
  VisitorApprovalStatus,
  tenantRoles,
} from "@the-office-on-rent/shared";
import { ApiError } from "../../http/api-error.js";
import { LocationModel } from "../inventory/inventory.models.js";
import { createNotification } from "../notifications/notification.service.js";
import { recordAuditEvent } from "../security/audit.service.js";
import {
  AnnouncementModel,
  MeetingRoomBookingModel,
  MeetingRoomModel,
  SupportTicketModel,
  VisitorRequestModel,
} from "./operations.models.js";
import type {
  announcementSchema,
  meetingBookingSchema,
  meetingBookingStatusSchema,
  meetingRoomSchema,
  ticketAssignSchema,
  ticketCommentSchema,
  ticketCreateSchema,
  ticketInternalNoteSchema,
  ticketStatusSchema,
  visitorCheckSchema,
  visitorCreateSchema,
  visitorStatusSchema,
} from "./operations.validation.js";
import type { z } from "zod";

type Scope = NonNullable<Request["scope"]>;

function oid(id: string | Types.ObjectId) {
  if (typeof id !== "string") return id;
  if (!Types.ObjectId.isValid(id)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(id);
}

function operatorOid(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return oid(scope.operatorId);
}

function actor(request: Request) {
  return request.auth?.userId ? oid(request.auth.userId) : undefined;
}

function isTenant(request: Request) {
  return Boolean(request.auth?.roles.some((role) => tenantRoles.includes(role)));
}

function tenantId(scope: Scope, inputTenantId?: string, request?: Request) {
  if (scope.tenantId) return scope.tenantId;
  if (request && isTenant(request)) throw ApiError.forbidden("Tenant scope is required");
  return inputTenantId;
}

async function assertLocation(
  scope: Scope,
  locationId?: string | Types.ObjectId,
  request?: Request,
) {
  if (!locationId) return;
  const location = await LocationModel.findOne({
    _id: oid(locationId),
    operatorId: operatorOid(scope),
    archivedAt: { $exists: false },
  }).lean();
  if (!location) throw ApiError.notFound("Location not found");
  const id = location._id.toString();
  if (
    request?.auth &&
    !request.auth.isPlatformAdmin &&
    request.auth.locationIds.length > 0 &&
    !request.auth.locationIds.includes(id)
  ) {
    throw ApiError.forbidden("Location is outside the authenticated user scope");
  }
}

function serialize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Types.ObjectId) return value.toString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key === "_id" ? "id" : key, serialize(entry)]),
    );
  }
  return value;
}

function maskContact(value?: string) {
  if (!value) return undefined;
  if (value.includes("@")) {
    const [name, domain] = value.split("@");
    return `${name?.slice(0, 2) ?? ""}***@${domain ?? "hidden"}`;
  }
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `***${digits.slice(-4)}` : "***";
}

function ticketForAudience(ticket: Record<string, unknown>, tenantView: boolean) {
  const serialized = serialize(ticket) as Record<string, unknown>;
  if (tenantView) delete serialized["internalNotes"];
  return serialized;
}

async function audit(
  scope: Scope,
  request: Request,
  action: string,
  metadata: Record<string, unknown>,
) {
  await recordAuditEvent({
    request,
    action,
    actorUserId: request.auth?.userId,
    operatorId: scope.operatorId,
    metadata,
  });
}

async function ticketNotification(scope: Scope, ticketId: string, event: string) {
  const tenantCompanyId = scope.tenantId;
  if (!tenantCompanyId) return;
  await createNotification(scope, {
    eventType: NotificationEventType.KycActionRequired,
    channel: NotificationChannel.InApp,
    tenantCompanyId,
    variables: { companyName: "Tenant", event },
    idempotencyKey: `${scope.operatorId}:ticket:${ticketId}:${event}:${Date.now()}`,
  });
}

export async function createTicket(
  scope: Scope,
  input: z.infer<typeof ticketCreateSchema>,
  request: Request,
) {
  await assertLocation(scope, input.locationId, request);
  const effectiveTenantId = tenantId(scope, input.tenantCompanyId, request);
  const now = new Date();
  const ticket = await SupportTicketModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: effectiveTenantId ? oid(effectiveTenantId) : undefined,
    locationId: input.locationId ? oid(input.locationId) : undefined,
    category: input.category,
    priority: input.priority,
    status: TicketStatus.Open,
    title: input.title,
    description: input.description,
    slaDueAt: new Date(now.getTime() + 24 * 60 * 60_000),
    comments: [],
    internalNotes: [],
    attachments: input.attachments,
    createdByUserId: actor(request),
    updatedByUserId: actor(request),
  });
  await audit(scope, request, "operations.ticket_created", { ticketId: ticket._id.toString() });
  await ticketNotification(scope, ticket._id.toString(), "created");
  return ticketForAudience(ticket.toObject(), isTenant(request));
}

export async function listTickets(scope: Scope, request: Request) {
  const filter: Record<string, unknown> = { operatorId: operatorOid(scope) };
  if (scope.tenantId) filter.tenantCompanyId = oid(scope.tenantId);
  if (request.auth && request.auth.locationIds.length > 0 && !request.auth.isPlatformAdmin) {
    filter.$or = [
      { locationId: { $in: request.auth.locationIds.map((id) => oid(id)) } },
      { locationId: { $exists: false } },
    ];
  }
  const tickets = await SupportTicketModel.find(filter).sort({ createdAt: -1 }).lean();
  return tickets.map((ticket) => ticketForAudience(ticket, isTenant(request)));
}

export async function updateTicketStatus(
  scope: Scope,
  ticketId: string,
  input: z.infer<typeof ticketStatusSchema>,
  request: Request,
) {
  const ticket = await SupportTicketModel.findOne({
    _id: oid(ticketId),
    operatorId: operatorOid(scope),
  });
  if (!ticket) throw ApiError.notFound("Ticket not found");
  await assertLocation(scope, ticket.locationId, request);
  if (scope.tenantId && ticket.tenantCompanyId?.toString() !== scope.tenantId) {
    throw ApiError.forbidden("Ticket is outside tenant scope");
  }
  ticket.status = input.status;
  ticket.updatedByUserId = actor(request);
  if (input.status === TicketStatus.InProgress && !ticket.firstResponseAt) {
    ticket.firstResponseAt = new Date();
  }
  if (input.status === TicketStatus.Resolved) {
    ticket.resolvedAt = new Date();
    ticket.resolutionSummary = input.resolutionSummary ?? ticket.resolutionSummary;
  }
  if (input.status === TicketStatus.Closed) ticket.closedAt = new Date();
  if (input.status === TicketStatus.Reopened) ticket.reopenedAt = new Date();
  await ticket.save();
  await audit(scope, request, "operations.ticket_status_updated", {
    ticketId,
    status: input.status,
  });
  await ticketNotification(scope, ticketId, input.status);
  return ticketForAudience(ticket.toObject(), isTenant(request));
}

export async function assignTicket(
  scope: Scope,
  ticketId: string,
  input: z.infer<typeof ticketAssignSchema>,
  request: Request,
) {
  const ticket = await SupportTicketModel.findOneAndUpdate(
    { _id: oid(ticketId), operatorId: operatorOid(scope) },
    {
      $set: {
        assignedStaffUserId: oid(input.assignedStaffUserId),
        status: TicketStatus.Assigned,
        updatedByUserId: actor(request),
      },
    },
    { new: true },
  );
  if (!ticket) throw ApiError.notFound("Ticket not found");
  await assertLocation(scope, ticket.locationId, request);
  await audit(scope, request, "operations.ticket_assigned", { ticketId });
  return ticketForAudience(ticket.toObject(), isTenant(request));
}

export async function addTicketComment(
  scope: Scope,
  ticketId: string,
  input: z.infer<typeof ticketCommentSchema>,
  request: Request,
) {
  const ticket = await SupportTicketModel.findOne({
    _id: oid(ticketId),
    operatorId: operatorOid(scope),
  });
  if (!ticket) throw ApiError.notFound("Ticket not found");
  if (scope.tenantId && ticket.tenantCompanyId?.toString() !== scope.tenantId) {
    throw ApiError.forbidden("Ticket is outside tenant scope");
  }
  ticket.comments.push({
    authorUserId: actor(request),
    body: input.body,
    attachments: input.attachments,
    createdAt: new Date(),
  });
  await ticket.save();
  await audit(scope, request, "operations.ticket_commented", { ticketId });
  return ticketForAudience(ticket.toObject(), isTenant(request));
}

export async function addInternalNote(
  scope: Scope,
  ticketId: string,
  input: z.infer<typeof ticketInternalNoteSchema>,
  request: Request,
) {
  if (isTenant(request)) throw ApiError.forbidden("Tenant users cannot add internal notes");
  const ticket = await SupportTicketModel.findOne({
    _id: oid(ticketId),
    operatorId: operatorOid(scope),
  });
  if (!ticket) throw ApiError.notFound("Ticket not found");
  await assertLocation(scope, ticket.locationId, request);
  ticket.internalNotes.push({
    authorUserId: actor(request),
    body: input.body,
    createdAt: new Date(),
  });
  await ticket.save();
  await audit(scope, request, "operations.ticket_internal_note_added", { ticketId });
  return ticketForAudience(ticket.toObject(), false);
}

export async function createVisitor(
  scope: Scope,
  input: z.infer<typeof visitorCreateSchema>,
  request: Request,
) {
  await assertLocation(scope, input.locationId, request);
  const effectiveTenantId = tenantId(scope, input.tenantCompanyId, request);
  const visitor = await VisitorRequestModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: effectiveTenantId ? oid(effectiveTenantId) : undefined,
    locationId: oid(input.locationId),
    hostTenantMemberId: input.hostTenantMemberId ? oid(input.hostTenantMemberId) : undefined,
    hostEmployeeName: input.hostEmployeeName,
    visitStartAt: input.visitStartAt,
    visitEndAt: input.visitEndAt,
    visitorName: input.visitorName,
    visitorEmail: input.visitorEmail,
    visitorPhone: input.visitorPhone,
    purpose: input.purpose,
    approvalStatus: VisitorApprovalStatus.Pending,
    passCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
    createdByUserId: actor(request),
    updatedByUserId: actor(request),
  });
  await audit(scope, request, "operations.visitor_created", { visitorId: visitor._id.toString() });
  return serializeVisitor(visitor.toObject(), isTenant(request));
}

function serializeVisitor(visitor: Record<string, unknown>, tenantView: boolean) {
  const result = serialize(visitor) as Record<string, unknown>;
  if (tenantView) {
    delete result["receptionNotes"];
    delete result["passCode"];
  } else {
    result["visitorEmail"] = maskContact(result["visitorEmail"] as string | undefined);
    result["visitorPhone"] = maskContact(result["visitorPhone"] as string | undefined);
  }
  return result;
}

export async function listVisitors(scope: Scope, request: Request) {
  const filter: Record<string, unknown> = { operatorId: operatorOid(scope) };
  if (scope.tenantId) filter.tenantCompanyId = oid(scope.tenantId);
  if (request.auth && request.auth.locationIds.length > 0 && !request.auth.isPlatformAdmin) {
    filter.locationId = { $in: request.auth.locationIds.map((id) => oid(id)) };
  }
  const visitors = await VisitorRequestModel.find(filter)
    .sort({ visitStartAt: -1 })
    .limit(100)
    .lean();
  return visitors.map((visitor) => serializeVisitor(visitor, isTenant(request)));
}

export async function updateVisitor(
  scope: Scope,
  visitorId: string,
  input: z.infer<typeof visitorStatusSchema>,
  request: Request,
) {
  const visitor = await VisitorRequestModel.findOne({
    _id: oid(visitorId),
    operatorId: operatorOid(scope),
  });
  if (!visitor) throw ApiError.notFound("Visitor request not found");
  await assertLocation(scope, visitor.locationId, request);
  if (input.approvalStatus) visitor.approvalStatus = input.approvalStatus;
  if (input.receptionNotes) visitor.receptionNotes = input.receptionNotes;
  visitor.updatedByUserId = actor(request);
  await visitor.save();
  await audit(scope, request, "operations.visitor_updated", { visitorId });
  return serializeVisitor(visitor.toObject(), isTenant(request));
}

export async function checkVisitor(
  scope: Scope,
  visitorId: string,
  action: "in" | "out",
  input: z.infer<typeof visitorCheckSchema>,
  request: Request,
) {
  const visitor = await VisitorRequestModel.findOne({
    _id: oid(visitorId),
    operatorId: operatorOid(scope),
  });
  if (!visitor) throw ApiError.notFound("Visitor request not found");
  await assertLocation(scope, visitor.locationId, request);
  if (action === "in") visitor.checkedInAt = input.at ?? new Date();
  if (action === "out") visitor.checkedOutAt = input.at ?? new Date();
  if (input.receptionNotes) visitor.receptionNotes = input.receptionNotes;
  await visitor.save();
  await audit(scope, request, `operations.visitor_checked_${action}`, { visitorId });
  return serializeVisitor(visitor.toObject(), isTenant(request));
}

export async function createMeetingRoom(
  scope: Scope,
  input: z.infer<typeof meetingRoomSchema>,
  request: Request,
) {
  await assertLocation(scope, input.locationId, request);
  const room = await MeetingRoomModel.findOneAndUpdate(
    {
      operatorId: operatorOid(scope),
      locationId: oid(input.locationId),
      code: input.code.toUpperCase(),
    },
    {
      $set: {
        ...input,
        code: input.code.toUpperCase(),
        operatorId: operatorOid(scope),
        locationId: oid(input.locationId),
        amenityIds: input.amenityIds.map((id) => oid(id)),
      },
    },
    { new: true, upsert: true },
  ).lean();
  await audit(scope, request, "operations.meeting_room_upserted", {
    meetingRoomId: room?._id.toString(),
  });
  return serialize(room);
}

export async function listMeetingRooms(scope: Scope, request: Request) {
  const filter: Record<string, unknown> = { operatorId: operatorOid(scope), active: true };
  if (request.auth && request.auth.locationIds.length > 0 && !request.auth.isPlatformAdmin) {
    filter.locationId = { $in: request.auth.locationIds.map((id) => oid(id)) };
  }
  const rooms = await MeetingRoomModel.find(filter).sort({ name: 1 }).lean();
  return serialize(rooms);
}

async function assertMeetingConflict(
  operatorId: Types.ObjectId,
  meetingRoomId: Types.ObjectId,
  startAt: Date,
  endAt: Date,
) {
  if (endAt <= startAt) throw ApiError.badRequest("Meeting end time must be after start time");
  const conflict = await MeetingRoomBookingModel.exists({
    operatorId,
    meetingRoomId,
    status: { $in: [MeetingBookingStatus.Requested, MeetingBookingStatus.Approved] },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  });
  if (conflict) throw ApiError.conflict("Meeting room is unavailable for the selected time");
}

export async function createMeetingBooking(
  scope: Scope,
  input: z.infer<typeof meetingBookingSchema>,
  request: Request,
) {
  const room = await MeetingRoomModel.findOne({
    _id: oid(input.meetingRoomId),
    operatorId: operatorOid(scope),
    active: true,
  }).lean();
  if (!room) throw ApiError.notFound("Meeting room not found");
  await assertLocation(scope, room.locationId, request);
  if (input.attendeeCount > room.capacity)
    throw ApiError.badRequest("Attendee count exceeds room capacity");
  await assertMeetingConflict(operatorOid(scope), room._id, input.startAt, input.endAt);
  const effectiveTenantId = tenantId(scope, input.tenantCompanyId, request);
  const hours = Math.ceil((input.endAt.getTime() - input.startAt.getTime()) / 3_600_000);
  const booking = await MeetingRoomBookingModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: effectiveTenantId ? oid(effectiveTenantId) : undefined,
    locationId: room.locationId,
    meetingRoomId: room._id,
    bookedByUserId: actor(request),
    title: input.title,
    startAt: input.startAt,
    endAt: input.endAt,
    status: room.approvalRequired ? MeetingBookingStatus.Requested : MeetingBookingStatus.Approved,
    attendeeCount: input.attendeeCount,
    billable: input.billable,
    chargePaise: input.billable ? hours * room.hourlyPricePaise : 0,
  });
  await audit(scope, request, "operations.meeting_booking_created", {
    bookingId: booking._id.toString(),
  });
  return serialize(booking.toObject());
}

export async function listMeetingBookings(scope: Scope, request: Request) {
  const filter: Record<string, unknown> = { operatorId: operatorOid(scope) };
  if (scope.tenantId) filter.tenantCompanyId = oid(scope.tenantId);
  if (request.auth && request.auth.locationIds.length > 0 && !request.auth.isPlatformAdmin) {
    filter.locationId = { $in: request.auth.locationIds.map((id) => oid(id)) };
  }
  const bookings = await MeetingRoomBookingModel.find(filter).sort({ startAt: -1 }).lean();
  return serialize(bookings);
}

export async function updateMeetingBooking(
  scope: Scope,
  bookingId: string,
  input: z.infer<typeof meetingBookingStatusSchema>,
  request: Request,
) {
  const booking = await MeetingRoomBookingModel.findOne({
    _id: oid(bookingId),
    operatorId: operatorOid(scope),
  });
  if (!booking) throw ApiError.notFound("Meeting booking not found");
  await assertLocation(scope, booking.locationId, request);
  if (scope.tenantId && booking.tenantCompanyId?.toString() !== scope.tenantId) {
    throw ApiError.forbidden("Meeting booking is outside tenant scope");
  }
  booking.status = input.status;
  if (input.status === MeetingBookingStatus.Cancelled)
    booking.cancellationReason = input.cancellationReason;
  await booking.save();
  await audit(scope, request, "operations.meeting_booking_updated", {
    bookingId,
    status: input.status,
  });
  return serialize(booking.toObject());
}

export async function createAnnouncement(
  scope: Scope,
  input: z.infer<typeof announcementSchema>,
  request: Request,
) {
  if (input.locationId) await assertLocation(scope, input.locationId, request);
  const announcement = await AnnouncementModel.create({
    operatorId: operatorOid(scope),
    audience: input.audience,
    locationId: input.locationId ? oid(input.locationId) : undefined,
    tenantCompanyId: input.tenantCompanyId ? oid(input.tenantCompanyId) : undefined,
    title: input.title,
    body: input.body,
    visibleFrom: input.visibleFrom,
    visibleUntil: input.visibleUntil,
    published: input.published,
    createdByUserId: actor(request),
  });
  await audit(scope, request, "operations.announcement_created", {
    announcementId: announcement._id.toString(),
  });
  return serialize(announcement.toObject());
}

export async function listAnnouncements(scope: Scope, request: Request, now = new Date()) {
  const visibility: Record<string, unknown>[] = [{ audience: AnnouncementAudience.OperatorWide }];
  if (scope.tenantId)
    visibility.push({
      audience: AnnouncementAudience.Tenant,
      tenantCompanyId: oid(scope.tenantId),
    });
  if (request.auth?.locationIds.length) {
    visibility.push({
      audience: AnnouncementAudience.Location,
      locationId: { $in: request.auth.locationIds.map((id) => oid(id)) },
    });
  }
  const announcements = await AnnouncementModel.find({
    operatorId: operatorOid(scope),
    published: true,
    visibleFrom: { $lte: now },
    $or: visibility,
    $and: [{ $or: [{ visibleUntil: { $exists: false } }, { visibleUntil: { $gte: now } }] }],
  })
    .sort({ visibleFrom: -1 })
    .lean();
  return serialize(announcements);
}
