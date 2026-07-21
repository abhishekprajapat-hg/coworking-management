import { AgreementState, BillingFrequency } from "@the-office-on-rent/shared";
import { z } from "zod";

const dateString = z.coerce.date();

export const agreementCreateSchema = z.object({
  quotationId: z.string().min(1),
  reservationId: z.string().optional(),
  lockInMonths: z.number().int().nonnegative().default(0),
  noticePeriodDays: z.number().int().nonnegative().default(30),
  billingFrequency: z.nativeEnum(BillingFrequency).default(BillingFrequency.Monthly),
  agreedRentPaise: z.number().int().nonnegative().optional(),
  securityDepositPaise: z.number().int().nonnegative().optional(),
  includedServices: z.array(z.string().min(1)).default([]),
  rentIncrementClause: z.string().optional(),
  terms: z.string().optional(),
  notes: z.string().optional(),
});

export const agreementTransitionSchema = z.object({
  state: z.nativeEnum(AgreementState),
});

export const signedDocumentSchema = z.object({
  fileName: z.string().min(1),
  contentBase64: z.string().min(1),
});

export const activationSchema = z.object({
  depositPaidPaise: z.number().int().nonnegative().default(0),
});

export const checklistSchema = z.object({
  key: z.string().min(1),
  status: z.enum(["PENDING", "COMPLETED", "WAIVED"]),
});

export const renewalSchema = z.object({
  startDate: dateString,
  endDate: dateString,
  agreedRentPaise: z.number().int().nonnegative().optional(),
  securityDepositPaise: z.number().int().nonnegative().optional(),
  rentIncrementClause: z.string().optional(),
  notes: z.string().optional(),
});

export const terminationSchema = z.object({
  requestedMoveOutDate: dateString,
  reason: z.string().min(1),
});

export const prerequisiteConfigSchema = z.object({
  requireKycApproved: z.boolean().default(true),
  requireDepositPaid: z.boolean().default(true),
  depositMinimumPaise: z.number().int().nonnegative().optional(),
  moveInChecklist: z
    .array(z.string().min(1))
    .default(["Documents verified", "Access cards issued"]),
  moveOutChecklist: z.array(z.string().min(1)).default(["Keys returned", "Inventory inspected"]),
});
