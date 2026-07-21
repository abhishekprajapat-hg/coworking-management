import { Schema, model, type Types } from "mongoose";
import {
  AnnouncementAudience,
  MeetingBookingStatus,
  TicketPriority,
  TicketStatus,
  VisitorApprovalStatus,
} from "@the-office-on-rent/shared";

type Attachment = {
  originalFileName: string;
  storageKey?: string;
  mimeType: string;
  fileSizeBytes: number;
};

type PublicComment = {
  authorUserId?: Types.ObjectId;
  body: string;
  attachments: Attachment[];
  createdAt: Date;
};

type InternalNote = {
  authorUserId?: Types.ObjectId;
  body: string;
  createdAt: Date;
};

export type SupportTicketDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  locationId?: Types.ObjectId;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  title: string;
  description: string;
  slaDueAt?: Date;
  firstResponseAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  assignedStaffUserId?: Types.ObjectId;
  comments: PublicComment[];
  internalNotes: InternalNote[];
  attachments: Attachment[];
  resolutionSummary?: string;
  reopenedAt?: Date;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type VisitorRequestDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  locationId: Types.ObjectId;
  hostTenantMemberId?: Types.ObjectId;
  hostEmployeeName: string;
  visitStartAt: Date;
  visitEndAt?: Date;
  visitorName: string;
  visitorEmail?: string;
  visitorPhone?: string;
  purpose: string;
  approvalStatus: VisitorApprovalStatus;
  checkedInAt?: Date;
  checkedOutAt?: Date;
  receptionNotes?: string;
  passCode?: string;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type MeetingRoomDocument = {
  operatorId: Types.ObjectId;
  locationId: Types.ObjectId;
  name: string;
  code: string;
  capacity: number;
  amenityIds: Types.ObjectId[];
  hourlyPricePaise: number;
  approvalRequired: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type MeetingRoomBookingDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  locationId: Types.ObjectId;
  meetingRoomId: Types.ObjectId;
  bookedByUserId?: Types.ObjectId;
  title: string;
  startAt: Date;
  endAt: Date;
  status: MeetingBookingStatus;
  attendeeCount: number;
  billable: boolean;
  chargePaise: number;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AnnouncementDocument = {
  operatorId: Types.ObjectId;
  audience: AnnouncementAudience;
  locationId?: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  title: string;
  body: string;
  visibleFrom: Date;
  visibleUntil?: Date;
  published: boolean;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const attachmentSchema = new Schema<Attachment>(
  {
    originalFileName: { type: String, required: true },
    storageKey: { type: String },
    mimeType: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const commentSchema = new Schema<PublicComment>(
  {
    authorUserId: { type: Schema.Types.ObjectId, ref: "User" },
    body: { type: String, required: true },
    attachments: [attachmentSchema],
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const internalNoteSchema = new Schema<InternalNote>(
  {
    authorUserId: { type: Schema.Types.ObjectId, ref: "User" },
    body: { type: String, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const supportTicketSchema = new Schema<SupportTicketDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany", index: true },
    locationId: { type: Schema.Types.ObjectId, ref: "Location", index: true },
    category: { type: String, required: true, trim: true },
    priority: { type: String, enum: Object.values(TicketPriority), required: true },
    status: { type: String, enum: Object.values(TicketStatus), required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    slaDueAt: { type: Date },
    firstResponseAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    assignedStaffUserId: { type: Schema.Types.ObjectId, ref: "User" },
    comments: [commentSchema],
    internalNotes: [internalNoteSchema],
    attachments: [attachmentSchema],
    resolutionSummary: { type: String },
    reopenedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
supportTicketSchema.index({ operatorId: 1, tenantCompanyId: 1, status: 1, createdAt: -1 });
supportTicketSchema.index({ operatorId: 1, locationId: 1, status: 1 });

const visitorRequestSchema = new Schema<VisitorRequestDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany", index: true },
    locationId: objectId,
    hostTenantMemberId: { type: Schema.Types.ObjectId, ref: "TenantMember" },
    hostEmployeeName: { type: String, required: true },
    visitStartAt: { type: Date, required: true },
    visitEndAt: { type: Date },
    visitorName: { type: String, required: true },
    visitorEmail: { type: String },
    visitorPhone: { type: String },
    purpose: { type: String, required: true },
    approvalStatus: { type: String, enum: Object.values(VisitorApprovalStatus), required: true },
    checkedInAt: { type: Date },
    checkedOutAt: { type: Date },
    receptionNotes: { type: String },
    passCode: { type: String },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
visitorRequestSchema.index({ operatorId: 1, locationId: 1, visitStartAt: 1 });
visitorRequestSchema.index({ operatorId: 1, tenantCompanyId: 1, visitStartAt: -1 });

const meetingRoomSchema = new Schema<MeetingRoomDocument>(
  {
    operatorId: objectId,
    locationId: objectId,
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    capacity: { type: Number, required: true, min: 1 },
    amenityIds: [{ type: Schema.Types.ObjectId, ref: "Amenity" }],
    hourlyPricePaise: { type: Number, required: true, min: 0 },
    approvalRequired: { type: Boolean, required: true, default: true },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
meetingRoomSchema.index({ operatorId: 1, locationId: 1, code: 1 }, { unique: true });

const meetingRoomBookingSchema = new Schema<MeetingRoomBookingDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany", index: true },
    locationId: objectId,
    meetingRoomId: objectId,
    bookedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    title: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: { type: String, enum: Object.values(MeetingBookingStatus), required: true },
    attendeeCount: { type: Number, required: true, min: 1 },
    billable: { type: Boolean, required: true, default: false },
    chargePaise: { type: Number, required: true, default: 0 },
    cancellationReason: { type: String },
  },
  { timestamps: true },
);
meetingRoomBookingSchema.index({ operatorId: 1, meetingRoomId: 1, startAt: 1, endAt: 1 });
meetingRoomBookingSchema.index({ operatorId: 1, tenantCompanyId: 1, startAt: -1 });

const announcementSchema = new Schema<AnnouncementDocument>(
  {
    operatorId: objectId,
    audience: { type: String, enum: Object.values(AnnouncementAudience), required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "Location", index: true },
    tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany", index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    visibleFrom: { type: Date, required: true },
    visibleUntil: { type: Date },
    published: { type: Boolean, required: true, default: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
announcementSchema.index({ operatorId: 1, audience: 1, visibleFrom: -1 });

export const SupportTicketModel = model<SupportTicketDocument>(
  "SupportTicket",
  supportTicketSchema,
);
export const VisitorRequestModel = model<VisitorRequestDocument>(
  "VisitorRequest",
  visitorRequestSchema,
);
export const MeetingRoomModel = model<MeetingRoomDocument>("MeetingRoom", meetingRoomSchema);
export const MeetingRoomBookingModel = model<MeetingRoomBookingDocument>(
  "MeetingRoomBooking",
  meetingRoomBookingSchema,
);
export const AnnouncementModel = model<AnnouncementDocument>("Announcement", announcementSchema);
