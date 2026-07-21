import { Schema, model, type Types } from "mongoose";
import {
  AgreementState,
  BillingFrequency,
  ChecklistItemStatus,
  SignatureStatus,
} from "@the-office-on-rent/shared";
import type {
  CommercialResourceSnapshot,
  QuotationItemDocument,
} from "../commercial/commercial.models.js";

type AgreementCommercialSnapshot = {
  currency: string;
  agreedRentPaise: number;
  securityDepositPaise: number;
  billingFrequency: BillingFrequency;
  lockInMonths: number;
  noticePeriodDays: number;
  includedServices: string[];
  rentIncrementClause?: string;
  terms?: string;
  notes?: string;
};

export type AgreementDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  locationId: Types.ObjectId;
  cabinId: Types.ObjectId;
  seatIds: Types.ObjectId[];
  quotationId: Types.ObjectId;
  quotationVersionId: Types.ObjectId;
  reservationId?: Types.ObjectId;
  allocationId?: Types.ObjectId;
  currentVersionId?: Types.ObjectId;
  state: AgreementState;
  signatureStatus: SignatureStatus;
  startDate: Date;
  endDate: Date;
  activatedAt?: Date;
  sentForSignatureAt?: Date;
  signedAt?: Date;
  expiringAt?: Date;
  expiredAt?: Date;
  terminatedAt?: Date;
  renewedFromAgreementId?: Types.ObjectId;
  renewedToAgreementId?: Types.ObjectId;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type AgreementVersionDocument = {
  operatorId: Types.ObjectId;
  agreementId: Types.ObjectId;
  versionNumber: number;
  stateSnapshot: AgreementState;
  resourceSnapshot: CommercialResourceSnapshot;
  commercialSnapshot: AgreementCommercialSnapshot;
  quotationItems: QuotationItemDocument[];
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
};

export type AgreementStoredDocument = {
  operatorId: Types.ObjectId;
  agreementId: Types.ObjectId;
  originalFileName: string;
  storageKey: string;
  fileSizeBytes: number;
  mimeType: string;
  sha256: string;
  uploadedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type AgreementChecklistDocument = {
  operatorId: Types.ObjectId;
  agreementId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  phase: "MOVE_IN" | "MOVE_OUT";
  key: string;
  label: string;
  status: ChecklistItemStatus;
  completedAt?: Date;
  completedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type AgreementPrerequisiteConfigDocument = {
  operatorId: Types.ObjectId;
  requireKycApproved: boolean;
  requireDepositPaid: boolean;
  depositMinimumPaise?: number;
  moveInChecklist: string[];
  moveOutChecklist: string[];
  createdAt: Date;
  updatedAt: Date;
};

export type AgreementEventDocument = {
  operatorId: Types.ObjectId;
  agreementId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  actorUserId?: Types.ObjectId;
  action: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

export type RentEscalationDocument = {
  operatorId: Types.ObjectId;
  agreementId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  effectiveDate: Date;
  scheduledRentPaise: number;
  status: "SCHEDULED" | "APPLIED" | "CANCELLED";
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const commercialSnapshotSchema = new Schema<AgreementCommercialSnapshot>(
  {
    currency: { type: String, required: true, default: "INR" },
    agreedRentPaise: { type: Number, required: true, min: 0 },
    securityDepositPaise: { type: Number, required: true, min: 0 },
    billingFrequency: { type: String, enum: Object.values(BillingFrequency), required: true },
    lockInMonths: { type: Number, required: true, min: 0 },
    noticePeriodDays: { type: Number, required: true, min: 0 },
    includedServices: [{ type: String }],
    rentIncrementClause: { type: String },
    terms: { type: String },
    notes: { type: String },
  },
  { _id: false },
);

const resourceSnapshotSchema = new Schema<CommercialResourceSnapshot>(
  {
    rentalType: { type: String, required: true },
    locationId: objectId,
    floorId: objectId,
    cabinId: objectId,
    seatIds: [{ type: Schema.Types.ObjectId, required: true }],
    cabinNumber: { type: String, required: true },
    cabinName: { type: String, required: true },
    seatLabels: [{ type: String, required: true }],
    capacity: { type: Number, required: true },
    fullCabinMonthlyPricePaise: { type: Number, required: true },
    perSeatMonthlyPricePaise: { type: Number, required: true },
  },
  { _id: false },
);

const quotationItemSnapshotSchema = new Schema<QuotationItemDocument>(
  {
    type: { type: String, required: true },
    description: { type: String, required: true },
    quantity: { type: Number, required: true },
    unitAmountPaise: { type: Number, required: true },
    totalAmountPaise: { type: Number, required: true },
    taxable: { type: Boolean, required: true },
  },
  { _id: false },
);

const agreementSchema = new Schema<AgreementDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    locationId: objectId,
    cabinId: objectId,
    seatIds: [{ type: Schema.Types.ObjectId, required: true }],
    quotationId: objectId,
    quotationVersionId: objectId,
    reservationId: { type: Schema.Types.ObjectId, ref: "Reservation" },
    allocationId: { type: Schema.Types.ObjectId, ref: "Allocation" },
    currentVersionId: { type: Schema.Types.ObjectId, ref: "AgreementVersion" },
    state: { type: String, enum: Object.values(AgreementState), required: true },
    signatureStatus: { type: String, enum: Object.values(SignatureStatus), required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    activatedAt: { type: Date },
    sentForSignatureAt: { type: Date },
    signedAt: { type: Date },
    expiringAt: { type: Date },
    expiredAt: { type: Date },
    terminatedAt: { type: Date },
    renewedFromAgreementId: { type: Schema.Types.ObjectId, ref: "Agreement" },
    renewedToAgreementId: { type: Schema.Types.ObjectId, ref: "Agreement" },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
agreementSchema.index({ operatorId: 1, tenantCompanyId: 1, state: 1 });
agreementSchema.index({ operatorId: 1, endDate: 1, state: 1 });

const agreementVersionSchema = new Schema<AgreementVersionDocument>({
  operatorId: objectId,
  agreementId: objectId,
  versionNumber: { type: Number, required: true },
  stateSnapshot: { type: String, enum: Object.values(AgreementState), required: true },
  resourceSnapshot: { type: resourceSnapshotSchema, required: true },
  commercialSnapshot: { type: commercialSnapshotSchema, required: true },
  quotationItems: [quotationItemSnapshotSchema],
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});
agreementVersionSchema.index({ operatorId: 1, agreementId: 1, versionNumber: 1 }, { unique: true });

const agreementDocumentSchema = new Schema<AgreementStoredDocument>(
  {
    operatorId: objectId,
    agreementId: objectId,
    originalFileName: { type: String, required: true },
    storageKey: { type: String, required: true, unique: true },
    fileSizeBytes: { type: Number, required: true },
    mimeType: { type: String, required: true },
    sha256: { type: String, required: true },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
agreementDocumentSchema.index({ operatorId: 1, agreementId: 1, createdAt: -1 });

const agreementChecklistSchema = new Schema<AgreementChecklistDocument>(
  {
    operatorId: objectId,
    agreementId: objectId,
    tenantCompanyId: objectId,
    phase: { type: String, enum: ["MOVE_IN", "MOVE_OUT"], required: true },
    key: { type: String, required: true },
    label: { type: String, required: true },
    status: { type: String, enum: Object.values(ChecklistItemStatus), required: true },
    completedAt: { type: Date },
    completedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
agreementChecklistSchema.index(
  { operatorId: 1, agreementId: 1, phase: 1, key: 1 },
  { unique: true },
);

const prerequisiteConfigSchema = new Schema<AgreementPrerequisiteConfigDocument>(
  {
    operatorId: { type: Schema.Types.ObjectId, required: true },
    requireKycApproved: { type: Boolean, required: true, default: true },
    requireDepositPaid: { type: Boolean, required: true, default: true },
    depositMinimumPaise: { type: Number },
    moveInChecklist: [{ type: String, required: true }],
    moveOutChecklist: [{ type: String, required: true }],
  },
  { timestamps: true },
);
prerequisiteConfigSchema.index({ operatorId: 1 }, { unique: true });

const agreementEventSchema = new Schema<AgreementEventDocument>({
  operatorId: objectId,
  agreementId: objectId,
  tenantCompanyId: objectId,
  actorUserId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true, index: true },
  message: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, required: true, default: {} },
  createdAt: { type: Date, required: true, default: Date.now },
});
agreementEventSchema.index({ operatorId: 1, agreementId: 1, createdAt: -1 });

const rentEscalationSchema = new Schema<RentEscalationDocument>(
  {
    operatorId: objectId,
    agreementId: objectId,
    tenantCompanyId: objectId,
    effectiveDate: { type: Date, required: true },
    scheduledRentPaise: { type: Number, required: true },
    status: { type: String, enum: ["SCHEDULED", "APPLIED", "CANCELLED"], required: true },
  },
  { timestamps: true },
);
rentEscalationSchema.index({ operatorId: 1, agreementId: 1, effectiveDate: 1 });

export const AgreementModel = model<AgreementDocument>("Agreement", agreementSchema);
export const AgreementVersionModel = model<AgreementVersionDocument>(
  "AgreementVersion",
  agreementVersionSchema,
);
export const AgreementDocumentModel = model<AgreementStoredDocument>(
  "AgreementDocument",
  agreementDocumentSchema,
);
export const AgreementChecklistModel = model<AgreementChecklistDocument>(
  "AgreementChecklist",
  agreementChecklistSchema,
);
export const AgreementPrerequisiteConfigModel = model<AgreementPrerequisiteConfigDocument>(
  "AgreementPrerequisiteConfig",
  prerequisiteConfigSchema,
);
export const AgreementEventModel = model<AgreementEventDocument>(
  "AgreementEvent",
  agreementEventSchema,
);
export const RentEscalationModel = model<RentEscalationDocument>(
  "RentEscalation",
  rentEscalationSchema,
);
