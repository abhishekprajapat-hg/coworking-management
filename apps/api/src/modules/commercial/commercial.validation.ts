import {
  AllocationState,
  QuotationItemType,
  QuotationState,
  RentalType,
  ReservationState,
} from "@the-office-on-rent/shared";
import { z } from "zod";

const dateString = z.coerce.date();

export const availabilitySchema = z.object({
  locationId: z.string().optional(),
  cabinId: z.string().optional(),
  rentalType: z.nativeEnum(RentalType).optional(),
  startDate: dateString,
  endDate: dateString,
  seatsRequired: z.coerce.number().int().positive().optional(),
});

export const quotationItemSchema = z.object({
  type: z.nativeEnum(QuotationItemType),
  description: z.string().min(1),
  quantity: z.number().int().positive(),
  unitAmountPaise: z.number().int(),
  taxable: z.boolean().default(true),
});

export const quotationSchema = z.object({
  tenantCompanyId: z.string().min(1),
  rentalType: z.nativeEnum(RentalType),
  cabinId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).default([]),
  activationDate: dateString,
  startDate: dateString,
  endDate: dateString,
  validUntil: dateString.optional(),
  items: z.array(quotationItemSchema).min(1),
  notes: z.string().optional(),
});

export const quotationTransitionSchema = z.object({
  state: z.nativeEnum(QuotationState),
});

export const reservationSchema = z.object({
  tenantCompanyId: z.string().min(1),
  rentalType: z.nativeEnum(RentalType),
  cabinId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).default([]),
  startDate: dateString,
  endDate: dateString,
  expiresAt: dateString,
  quotationId: z.string().optional(),
});

export const reservationTransitionSchema = z.object({
  state: z.nativeEnum(ReservationState),
});

export const allocationSchema = z.object({
  tenantCompanyId: z.string().min(1),
  rentalType: z.nativeEnum(RentalType),
  cabinId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).default([]),
  activationDate: dateString,
  startDate: dateString,
  endDate: dateString,
  quotationId: z.string().optional(),
  quotationVersionId: z.string().optional(),
  amountPaise: z.number().int().nonnegative(),
});

export const allocationTransitionSchema = z.object({
  state: z.nativeEnum(AllocationState),
});
