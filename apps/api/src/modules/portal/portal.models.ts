import { Schema, model, type Types } from "mongoose";

export type TenantSeatAssignmentDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  agreementId: Types.ObjectId;
  allocationId: Types.ObjectId;
  seatId: Types.ObjectId;
  tenantMemberId: Types.ObjectId;
  assignedAt: Date;
  unassignedAt?: Date;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type TenantPortalRequestDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  requestedByUserId?: Types.ObjectId;
  type: "PAYMENT_REFERENCE" | "ADDITIONAL_SPACE" | "MOVE_OUT";
  status: "SUBMITTED" | "REVIEWED" | "CLOSED";
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
};

export type TenantNotificationPreferenceDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  userId: Types.ObjectId;
  emailInvoices: boolean;
  emailPayments: boolean;
  emailKyc: boolean;
  emailAnnouncements: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const seatAssignmentSchema = new Schema<TenantSeatAssignmentDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    agreementId: objectId,
    allocationId: objectId,
    seatId: objectId,
    tenantMemberId: objectId,
    assignedAt: { type: Date, required: true, default: Date.now },
    unassignedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
seatAssignmentSchema.index(
  { operatorId: 1, allocationId: 1, seatId: 1, unassignedAt: 1 },
  { unique: true, partialFilterExpression: { unassignedAt: { $exists: false } } },
);
seatAssignmentSchema.index({ operatorId: 1, tenantCompanyId: 1, tenantMemberId: 1 });

const portalRequestSchema = new Schema<TenantPortalRequestDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    requestedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    type: {
      type: String,
      enum: ["PAYMENT_REFERENCE", "ADDITIONAL_SPACE", "MOVE_OUT"],
      required: true,
    },
    status: { type: String, enum: ["SUBMITTED", "REVIEWED", "CLOSED"], required: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, required: true, default: {} },
  },
  { timestamps: true },
);
portalRequestSchema.index({ operatorId: 1, tenantCompanyId: 1, createdAt: -1 });

const notificationPreferenceSchema = new Schema<TenantNotificationPreferenceDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    userId: objectId,
    emailInvoices: { type: Boolean, required: true, default: true },
    emailPayments: { type: Boolean, required: true, default: true },
    emailKyc: { type: Boolean, required: true, default: true },
    emailAnnouncements: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);
notificationPreferenceSchema.index({ operatorId: 1, userId: 1 }, { unique: true });

export const TenantSeatAssignmentModel = model<TenantSeatAssignmentDocument>(
  "TenantSeatAssignment",
  seatAssignmentSchema,
);
export const TenantPortalRequestModel = model<TenantPortalRequestDocument>(
  "TenantPortalRequest",
  portalRequestSchema,
);
export const TenantNotificationPreferenceModel = model<TenantNotificationPreferenceDocument>(
  "TenantNotificationPreference",
  notificationPreferenceSchema,
);
