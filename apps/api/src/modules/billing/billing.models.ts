import { Schema, model, type Types } from "mongoose";
import {
  BillingMode,
  BillingScheduleFrequency,
  CreditNoteState,
  InvoiceItemType,
  InvoiceState,
  PaymentMethod,
  PaymentStatus,
  SecurityDepositTransactionType,
} from "@the-office-on-rent/shared";

export type InvoiceItemDocument = {
  type: InvoiceItemType;
  description: string;
  quantity: number;
  unitAmountPaise: number;
  discountPaise: number;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
};

export type InvoiceDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  agreementId: Types.ObjectId;
  invoiceNumber?: string;
  state: InvoiceState;
  currency: "INR";
  billingPeriodStart: Date;
  billingPeriodEnd: Date;
  issueDate?: Date;
  dueDate: Date;
  supplyStateCode: string;
  placeOfSupplyStateCode: string;
  items: InvoiceItemDocument[];
  subtotalPaise: number;
  discountPaise: number;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  paidPaise: number;
  creditAppliedPaise: number;
  amountDuePaise: number;
  voidedAt?: Date;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type CreditNoteDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  creditNoteNumber: string;
  state: CreditNoteState;
  reason: string;
  amountPaise: number;
  appliedPaise: number;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type PaymentDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  paymentNumber: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountPaise: number;
  allocatedPaise: number;
  refundedPaise: number;
  receivedAt: Date;
  reference?: string;
  notes?: string;
  provider?: string;
  providerPaymentId?: string;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type PaymentAllocationDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  paymentId?: Types.ObjectId;
  creditNoteId?: Types.ObjectId;
  invoiceId: Types.ObjectId;
  amountPaise: number;
  allocatedAt: Date;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
};

export type SecurityDepositTransactionDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  agreementId: Types.ObjectId;
  type: SecurityDepositTransactionType;
  amountPaise: number;
  transactionDate: Date;
  reference?: string;
  notes?: string;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
};

export type BillingScheduleDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  agreementId: Types.ObjectId;
  frequency: BillingScheduleFrequency;
  customIntervalMonths?: number;
  mode: BillingMode;
  nextRunAt: Date;
  active: boolean;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type TaxConfigurationDocument = {
  operatorId: Types.ObjectId;
  gstin?: string;
  supplyStateCode: string;
  cgstRateBps: number;
  sgstRateBps: number;
  igstRateBps: number;
  invoicePrefix: string;
  creditNotePrefix: string;
  paymentPrefix: string;
  nextInvoiceSequence: number;
  nextCreditNoteSequence: number;
  nextPaymentSequence: number;
  dueDays: number;
  lateFeePaise: number;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingEventDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId?: Types.ObjectId;
  invoiceId?: Types.ObjectId;
  paymentId?: Types.ObjectId;
  agreementId?: Types.ObjectId;
  actorUserId?: Types.ObjectId;
  action: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const invoiceItemSchema = new Schema<InvoiceItemDocument>(
  {
    type: { type: String, enum: Object.values(InvoiceItemType), required: true },
    description: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitAmountPaise: { type: Number, required: true },
    discountPaise: { type: Number, required: true, min: 0 },
    taxableAmountPaise: { type: Number, required: true },
    cgstPaise: { type: Number, required: true, min: 0 },
    sgstPaise: { type: Number, required: true, min: 0 },
    igstPaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true },
  },
  { _id: false },
);

const invoiceSchema = new Schema<InvoiceDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    agreementId: objectId,
    invoiceNumber: { type: String, index: true },
    state: { type: String, enum: Object.values(InvoiceState), required: true },
    currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    billingPeriodStart: { type: Date, required: true },
    billingPeriodEnd: { type: Date, required: true },
    issueDate: { type: Date },
    dueDate: { type: Date, required: true },
    supplyStateCode: { type: String, required: true },
    placeOfSupplyStateCode: { type: String, required: true },
    items: [invoiceItemSchema],
    subtotalPaise: { type: Number, required: true },
    discountPaise: { type: Number, required: true },
    taxableAmountPaise: { type: Number, required: true },
    cgstPaise: { type: Number, required: true },
    sgstPaise: { type: Number, required: true },
    igstPaise: { type: Number, required: true },
    totalPaise: { type: Number, required: true },
    paidPaise: { type: Number, required: true, default: 0 },
    creditAppliedPaise: { type: Number, required: true, default: 0 },
    amountDuePaise: { type: Number, required: true },
    voidedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
invoiceSchema.index({ operatorId: 1, tenantCompanyId: 1, state: 1 });
invoiceSchema.index(
  { operatorId: 1, agreementId: 1, billingPeriodStart: 1, billingPeriodEnd: 1 },
  { unique: true },
);

const creditNoteSchema = new Schema<CreditNoteDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    invoiceId: objectId,
    creditNoteNumber: { type: String, required: true, unique: true },
    state: { type: String, enum: Object.values(CreditNoteState), required: true },
    reason: { type: String, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    appliedPaise: { type: Number, required: true, default: 0 },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
creditNoteSchema.index({ operatorId: 1, tenantCompanyId: 1, createdAt: -1 });

const paymentSchema = new Schema<PaymentDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    paymentNumber: { type: String, required: true, unique: true },
    method: { type: String, enum: Object.values(PaymentMethod), required: true },
    status: { type: String, enum: Object.values(PaymentStatus), required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    allocatedPaise: { type: Number, required: true, default: 0 },
    refundedPaise: { type: Number, required: true, default: 0 },
    receivedAt: { type: Date, required: true },
    reference: { type: String },
    notes: { type: String },
    provider: { type: String },
    providerPaymentId: { type: String },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
paymentSchema.index({ operatorId: 1, tenantCompanyId: 1, receivedAt: -1 });

const paymentAllocationSchema = new Schema<PaymentAllocationDocument>({
  operatorId: objectId,
  tenantCompanyId: objectId,
  paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
  creditNoteId: { type: Schema.Types.ObjectId, ref: "CreditNote" },
  invoiceId: objectId,
  amountPaise: { type: Number, required: true, min: 1 },
  allocatedAt: { type: Date, required: true, default: Date.now },
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});
paymentAllocationSchema.index({ operatorId: 1, invoiceId: 1, createdAt: -1 });

const securityDepositTransactionSchema = new Schema<SecurityDepositTransactionDocument>({
  operatorId: objectId,
  tenantCompanyId: objectId,
  agreementId: objectId,
  type: { type: String, enum: Object.values(SecurityDepositTransactionType), required: true },
  amountPaise: { type: Number, required: true, min: 1 },
  transactionDate: { type: Date, required: true, default: Date.now },
  reference: { type: String },
  notes: { type: String },
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});
securityDepositTransactionSchema.index({ operatorId: 1, agreementId: 1, createdAt: 1 });

const billingScheduleSchema = new Schema<BillingScheduleDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    agreementId: objectId,
    frequency: { type: String, enum: Object.values(BillingScheduleFrequency), required: true },
    customIntervalMonths: { type: Number, min: 1 },
    mode: { type: String, enum: Object.values(BillingMode), required: true },
    nextRunAt: { type: Date, required: true },
    active: { type: Boolean, required: true, default: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
billingScheduleSchema.index({ operatorId: 1, agreementId: 1, active: 1 });
billingScheduleSchema.index({ operatorId: 1, nextRunAt: 1, active: 1 });

const taxConfigurationSchema = new Schema<TaxConfigurationDocument>(
  {
    operatorId: { type: Schema.Types.ObjectId, required: true },
    gstin: { type: String },
    supplyStateCode: { type: String, required: true },
    cgstRateBps: { type: Number, required: true, default: 900 },
    sgstRateBps: { type: Number, required: true, default: 900 },
    igstRateBps: { type: Number, required: true, default: 1800 },
    invoicePrefix: { type: String, required: true, default: "INV" },
    creditNotePrefix: { type: String, required: true, default: "CN" },
    paymentPrefix: { type: String, required: true, default: "PAY" },
    nextInvoiceSequence: { type: Number, required: true, default: 1 },
    nextCreditNoteSequence: { type: Number, required: true, default: 1 },
    nextPaymentSequence: { type: Number, required: true, default: 1 },
    dueDays: { type: Number, required: true, default: 7 },
    lateFeePaise: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);
taxConfigurationSchema.index({ operatorId: 1 }, { unique: true });

const billingEventSchema = new Schema<BillingEventDocument>({
  operatorId: objectId,
  tenantCompanyId: { type: Schema.Types.ObjectId, ref: "TenantCompany" },
  invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
  paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
  agreementId: { type: Schema.Types.ObjectId, ref: "Agreement" },
  actorUserId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true, index: true },
  message: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, required: true, default: {} },
  createdAt: { type: Date, required: true, default: Date.now },
});
billingEventSchema.index({ operatorId: 1, tenantCompanyId: 1, createdAt: -1 });

export const InvoiceModel = model<InvoiceDocument>("Invoice", invoiceSchema);
export const CreditNoteModel = model<CreditNoteDocument>("CreditNote", creditNoteSchema);
export const PaymentModel = model<PaymentDocument>("Payment", paymentSchema);
export const PaymentAllocationModel = model<PaymentAllocationDocument>(
  "PaymentAllocation",
  paymentAllocationSchema,
);
export const SecurityDepositTransactionModel = model<SecurityDepositTransactionDocument>(
  "SecurityDepositTransaction",
  securityDepositTransactionSchema,
);
export const BillingScheduleModel = model<BillingScheduleDocument>(
  "BillingSchedule",
  billingScheduleSchema,
);
export const TaxConfigurationModel = model<TaxConfigurationDocument>(
  "TaxConfiguration",
  taxConfigurationSchema,
);
export const BillingEventModel = model<BillingEventDocument>("BillingEvent", billingEventSchema);
