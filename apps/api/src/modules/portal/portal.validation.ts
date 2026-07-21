import { z } from "zod";
import { CommunicationMethod, TenantMemberAccessStatus } from "@the-office-on-rent/shared";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Expected a MongoDB ObjectId");

export const portalCompanyUpdateSchema = z.object({
  displayName: z.string().trim().min(1).optional(),
  billingContact: z
    .object({
      name: z.string().trim().min(1),
      email: z.string().trim().email(),
      phone: z.string().trim().min(6),
    })
    .optional(),
  preferredCommunicationMethod: z
    .enum([CommunicationMethod.Email, CommunicationMethod.Phone, CommunicationMethod.WhatsApp])
    .optional(),
});

export const portalMemberSchema = z.object({
  fullName: z.string().trim().min(1),
  email: z.string().trim().email(),
  phone: z.string().trim().min(6),
  employeeIdentifier: z.string().trim().optional(),
  designation: z.string().trim().optional(),
  accessStatus: z
    .enum([TenantMemberAccessStatus.Active, TenantMemberAccessStatus.Deactivated])
    .default(TenantMemberAccessStatus.Active),
});

export const portalMemberUpdateSchema = portalMemberSchema.partial();

export const seatAssignmentSchema = z.object({
  tenantMemberId: objectId,
  seatId: objectId,
});

export const paymentReferenceSchema = z.object({
  invoiceId: objectId.optional(),
  amountPaise: z.number().int().min(1),
  reference: z.string().trim().min(2),
  paidAt: z.coerce.date().optional(),
  notes: z.string().trim().optional(),
});

export const additionalSpaceRequestSchema = z.object({
  seats: z.number().int().min(1).max(100).optional(),
  cabinPreference: z.string().trim().optional(),
  targetDate: z.coerce.date().optional(),
  message: z.string().trim().min(3),
});

export const moveOutRequestSchema = z.object({
  requestedMoveOutDate: z.coerce.date(),
  reason: z.string().trim().min(3),
});

export const notificationPreferenceSchema = z.object({
  emailInvoices: z.boolean(),
  emailPayments: z.boolean(),
  emailKyc: z.boolean(),
  emailAnnouncements: z.boolean(),
});
