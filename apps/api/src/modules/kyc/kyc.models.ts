import { Schema, model, type Types } from "mongoose";
import { DocumentStatus, KycRequirementType, KycState } from "@the-office-on-rent/shared";

export type KycRequirementDocument = {
  operatorId: Types.ObjectId;
  code: KycRequirementType;
  label: string;
  description?: string;
  required: boolean;
  appliesTo: "COMPANY" | "MEMBER" | "BOTH";
  allowedExtensions: string[];
  allowedMimeTypes: string[];
  maxFileSizeBytes: number;
  expiresAfterDays?: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type KycSubmissionDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  state: KycState;
  progressPercent: number;
  assignedReviewerUserId?: Types.ObjectId;
  reviewerUserId?: Types.ObjectId;
  reviewerRemarks?: string;
  submittedAt?: Date;
  reviewedAt?: Date;
  approvedAt?: Date;
  rejectedAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type DocumentDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  tenantMemberId?: Types.ObjectId;
  kycSubmissionId: Types.ObjectId;
  requirementId: Types.ObjectId;
  requirementCode: KycRequirementType;
  displayName: string;
  status: DocumentStatus;
  currentVersionId?: Types.ObjectId;
  expiryDate?: Date;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type DocumentVersionDocument = {
  operatorId: Types.ObjectId;
  documentId: Types.ObjectId;
  versionNumber: number;
  originalFileName: string;
  storageKey: string;
  fileSizeBytes: number;
  mimeType: string;
  extension: string;
  sha256: string;
  malwareScanStatus: "PENDING" | "CLEAN" | "INFECTED" | "FAILED";
  uploadedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type KycNotificationDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  userId?: Types.ObjectId;
  title: string;
  message: string;
  readAt?: Date;
  createdAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const kycRequirementSchema = new Schema<KycRequirementDocument>(
  {
    operatorId: objectId,
    code: { type: String, enum: Object.values(KycRequirementType), required: true },
    label: { type: String, required: true },
    description: { type: String },
    required: { type: Boolean, required: true, default: true },
    appliesTo: { type: String, enum: ["COMPANY", "MEMBER", "BOTH"], required: true },
    allowedExtensions: [{ type: String, required: true }],
    allowedMimeTypes: [{ type: String, required: true }],
    maxFileSizeBytes: { type: Number, required: true },
    expiresAfterDays: { type: Number },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
kycRequirementSchema.index({ operatorId: 1, code: 1 }, { unique: true });

const kycSubmissionSchema = new Schema<KycSubmissionDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    state: { type: String, enum: Object.values(KycState), required: true },
    progressPercent: { type: Number, required: true, default: 0 },
    assignedReviewerUserId: { type: Schema.Types.ObjectId, ref: "User" },
    reviewerUserId: { type: Schema.Types.ObjectId, ref: "User" },
    reviewerRemarks: { type: String },
    submittedAt: { type: Date },
    reviewedAt: { type: Date },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    expiresAt: { type: Date },
  },
  { timestamps: true },
);
kycSubmissionSchema.index({ operatorId: 1, tenantCompanyId: 1 }, { unique: true });
kycSubmissionSchema.index({ operatorId: 1, state: 1, updatedAt: -1 });

const documentSchema = new Schema<DocumentDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    tenantMemberId: { type: Schema.Types.ObjectId, ref: "TenantMember" },
    kycSubmissionId: objectId,
    requirementId: objectId,
    requirementCode: { type: String, enum: Object.values(KycRequirementType), required: true },
    displayName: { type: String, required: true },
    status: { type: String, enum: Object.values(DocumentStatus), required: true },
    currentVersionId: { type: Schema.Types.ObjectId, ref: "DocumentVersion" },
    expiryDate: { type: Date },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
documentSchema.index({ operatorId: 1, tenantCompanyId: 1, requirementId: 1 });

const documentVersionSchema = new Schema<DocumentVersionDocument>(
  {
    operatorId: objectId,
    documentId: objectId,
    versionNumber: { type: Number, required: true },
    originalFileName: { type: String, required: true },
    storageKey: { type: String, required: true, unique: true },
    fileSizeBytes: { type: Number, required: true },
    mimeType: { type: String, required: true },
    extension: { type: String, required: true },
    sha256: { type: String, required: true },
    malwareScanStatus: {
      type: String,
      enum: ["PENDING", "CLEAN", "INFECTED", "FAILED"],
      required: true,
    },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
documentVersionSchema.index({ operatorId: 1, documentId: 1, versionNumber: 1 }, { unique: true });

const notificationSchema = new Schema<KycNotificationDocument>({
  operatorId: objectId,
  tenantCompanyId: objectId,
  userId: { type: Schema.Types.ObjectId, ref: "User" },
  title: { type: String, required: true },
  message: { type: String, required: true },
  readAt: { type: Date },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const KycRequirementModel = model<KycRequirementDocument>(
  "KycRequirement",
  kycRequirementSchema,
);
export const KycSubmissionModel = model<KycSubmissionDocument>(
  "KycSubmission",
  kycSubmissionSchema,
);
export const DocumentModel = model<DocumentDocument>("Document", documentSchema);
export const DocumentVersionModel = model<DocumentVersionDocument>(
  "DocumentVersion",
  documentVersionSchema,
);
export const KycNotificationModel = model<KycNotificationDocument>(
  "KycNotification",
  notificationSchema,
);
