import { Schema, model, type Types } from "mongoose";
import {
  CommunicationMethod,
  TenantCompanyStatus,
  TenantCompanyType,
  TenantMemberAccessStatus,
} from "@the-office-on-rent/shared";

type Address = {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

type Contact = {
  name: string;
  email: string;
  phone: string;
};

export type TenantCompanyDocument = {
  operatorId: Types.ObjectId;
  legalName: string;
  displayName: string;
  companyType: TenantCompanyType;
  authorizedContact: Contact;
  billingContact: Contact;
  email: string;
  phone: string;
  normalizedEmail: string;
  normalizedPhone: string;
  pan?: string;
  normalizedPan?: string;
  gstin?: string;
  normalizedGstin?: string;
  cin?: string;
  normalizedCin?: string;
  registeredAddress: Address;
  billingAddress: Address;
  industry?: string;
  status: TenantCompanyStatus;
  notes?: string;
  preferredCommunicationMethod: CommunicationMethod;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type TenantMemberDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  userId?: Types.ObjectId;
  fullName: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  normalizedPhone: string;
  employeeIdentifier?: string;
  designation?: string;
  emergencyContact?: Contact;
  accessStatus: TenantMemberAccessStatus;
  joinDate?: Date;
  exitDate?: Date;
  archivedAt?: Date;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type TenantActivityDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  tenantMemberId?: Types.ObjectId;
  actorUserId?: Types.ObjectId;
  action: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const addressSchema = {
  line1: { type: String, required: true },
  line2: { type: String },
  city: { type: String, required: true },
  state: { type: String, required: true },
  postalCode: { type: String, required: true },
  country: { type: String, required: true, default: "India" },
};

const contactSchema = {
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
};

const optionalContactSchema = {
  name: { type: String },
  email: { type: String, lowercase: true, trim: true },
  phone: { type: String, trim: true },
};

const tenantCompanySchema = new Schema<TenantCompanyDocument>(
  {
    operatorId: objectId,
    legalName: { type: String, required: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    companyType: { type: String, enum: Object.values(TenantCompanyType), required: true },
    authorizedContact: contactSchema,
    billingContact: contactSchema,
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    normalizedEmail: { type: String, required: true, index: true },
    normalizedPhone: { type: String, required: true, index: true },
    pan: { type: String },
    normalizedPan: { type: String, index: true },
    gstin: { type: String },
    normalizedGstin: { type: String, index: true },
    cin: { type: String },
    normalizedCin: { type: String },
    registeredAddress: addressSchema,
    billingAddress: addressSchema,
    industry: { type: String },
    status: { type: String, enum: Object.values(TenantCompanyStatus), required: true },
    notes: { type: String },
    preferredCommunicationMethod: {
      type: String,
      enum: Object.values(CommunicationMethod),
      required: true,
    },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
tenantCompanySchema.index({ operatorId: 1, normalizedEmail: 1 });
tenantCompanySchema.index({ operatorId: 1, normalizedPhone: 1 });
tenantCompanySchema.index({ operatorId: 1, normalizedPan: 1 }, { sparse: true });
tenantCompanySchema.index({ operatorId: 1, normalizedGstin: 1 }, { sparse: true });
tenantCompanySchema.index({ operatorId: 1, status: 1, archivedAt: 1 });

const tenantMemberSchema = new Schema<TenantMemberDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    normalizedEmail: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    normalizedPhone: { type: String, required: true },
    employeeIdentifier: { type: String },
    designation: { type: String },
    emergencyContact: optionalContactSchema,
    accessStatus: { type: String, enum: Object.values(TenantMemberAccessStatus), required: true },
    joinDate: { type: Date },
    exitDate: { type: Date },
    archivedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
tenantMemberSchema.index({ operatorId: 1, tenantCompanyId: 1, normalizedEmail: 1 });
tenantMemberSchema.index({ operatorId: 1, tenantCompanyId: 1, normalizedPhone: 1 });
tenantMemberSchema.index({ operatorId: 1, tenantCompanyId: 1, accessStatus: 1, archivedAt: 1 });

const tenantActivitySchema = new Schema<TenantActivityDocument>({
  operatorId: objectId,
  tenantCompanyId: objectId,
  tenantMemberId: { type: Schema.Types.ObjectId, ref: "TenantMember" },
  actorUserId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true, index: true },
  message: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, required: true, default: {} },
  createdAt: { type: Date, required: true, default: Date.now },
});
tenantActivitySchema.index({ operatorId: 1, tenantCompanyId: 1, createdAt: -1 });

export const TenantCompanyModel = model<TenantCompanyDocument>(
  "TenantCompany",
  tenantCompanySchema,
);
export const TenantMemberModel = model<TenantMemberDocument>("TenantMember", tenantMemberSchema);
export const TenantActivityModel = model<TenantActivityDocument>(
  "TenantActivity",
  tenantActivitySchema,
);
