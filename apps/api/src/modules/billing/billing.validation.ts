import { z } from "zod";
import {
  BillingMode,
  BillingScheduleFrequency,
  InvoiceItemType,
  PaymentMethod,
  SecurityDepositTransactionType,
} from "@the-office-on-rent/shared";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Expected a MongoDB ObjectId");
const date = z.coerce.date();
const paise = z.number().int().min(0);

export const taxConfigurationSchema = z.object({
  gstin: z.string().trim().optional(),
  supplyStateCode: z.string().trim().min(2).max(2),
  cgstRateBps: z.number().int().min(0).max(10_000).default(900),
  sgstRateBps: z.number().int().min(0).max(10_000).default(900),
  igstRateBps: z.number().int().min(0).max(10_000).default(1800),
  invoicePrefix: z.string().trim().min(1).default("INV"),
  creditNotePrefix: z.string().trim().min(1).default("CN"),
  paymentPrefix: z.string().trim().min(1).default("PAY"),
  dueDays: z.number().int().min(0).max(120).default(7),
  lateFeePaise: paise.default(0),
});

export const invoiceChargeSchema = z.object({
  type: z.enum([
    InvoiceItemType.Maintenance,
    InvoiceItemType.Utility,
    InvoiceItemType.OptionalService,
    InvoiceItemType.SetupFee,
    InvoiceItemType.LateCharge,
  ]),
  description: z.string().trim().min(1),
  quantity: z.number().int().min(1).default(1),
  unitAmountPaise: z.number().int().min(1),
  discountPaise: paise.default(0),
  taxable: z.boolean().default(true),
});

export const invoiceCreateSchema = z.object({
  agreementId: objectId,
  billingPeriodStart: date,
  billingPeriodEnd: date,
  issueDate: date.optional(),
  placeOfSupplyStateCode: z.string().trim().min(2).max(2),
  discountPaise: paise.default(0),
  charges: z.array(invoiceChargeSchema).default([]),
});

export const invoiceIssueSchema = z.object({
  issueDate: date.optional(),
});

export const billingScheduleSchema = z.object({
  agreementId: objectId,
  frequency: z.enum([
    BillingScheduleFrequency.Monthly,
    BillingScheduleFrequency.Quarterly,
    BillingScheduleFrequency.Custom,
  ]),
  customIntervalMonths: z.number().int().min(1).max(24).optional(),
  mode: z.enum([BillingMode.Advance, BillingMode.Postpaid]),
  nextRunAt: date,
});

export const recurringRunSchema = z.object({
  runAt: date.optional(),
});

export const paymentSchema = z.object({
  tenantCompanyId: objectId,
  method: z.enum([
    PaymentMethod.Cash,
    PaymentMethod.BankTransfer,
    PaymentMethod.Upi,
    PaymentMethod.Cheque,
    PaymentMethod.Card,
    PaymentMethod.Provider,
  ]),
  amountPaise: z.number().int().min(1),
  receivedAt: date.optional(),
  reference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  provider: z.string().trim().optional(),
  providerPaymentId: z.string().trim().optional(),
});

export const paymentAllocationSchema = z.object({
  paymentId: objectId,
  invoiceId: objectId,
  amountPaise: z.number().int().min(1),
});

export const creditNoteSchema = z.object({
  invoiceId: objectId,
  amountPaise: z.number().int().min(1),
  reason: z.string().trim().min(3),
  applyImmediately: z.boolean().default(true),
});

export const depositTransactionSchema = z.object({
  agreementId: objectId,
  type: z.enum([
    SecurityDepositTransactionType.Requested,
    SecurityDepositTransactionType.Received,
    SecurityDepositTransactionType.Deducted,
    SecurityDepositTransactionType.RefundInitiated,
    SecurityDepositTransactionType.Refunded,
  ]),
  amountPaise: z.number().int().min(1),
  transactionDate: date.optional(),
  reference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const statementQuerySchema = z.object({
  tenantCompanyId: objectId,
});
