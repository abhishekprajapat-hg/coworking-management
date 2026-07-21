import { z } from "zod";
import { CabinType, OperationalStatus } from "@the-office-on-rent/shared";

const objectIdSchema = z.string().min(1);

export const paginationSchema = z.object({
  q: z.string().optional(),
  status: z.nativeEnum(OperationalStatus).optional(),
  locationId: z.string().optional(),
  floorId: z.string().optional(),
  sort: z.enum(["name", "code", "createdAt", "cabinNumber"]).optional(),
  order: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  includeArchived: z.coerce.boolean().default(false),
});

export const locationSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  address: z.object({
    line1: z.string().min(1),
    line2: z.string().optional(),
    city: z.string().min(1),
    state: z.string().min(1),
    postalCode: z.string().min(1),
  }),
  contactDetails: z.object({
    phone: z.string().optional(),
    email: z.string().email().optional(),
  }),
  businessHours: z.object({
    timezone: z.string().min(1),
    weekly: z.array(
      z.object({
        day: z.string().min(1),
        open: z.string().min(1),
        close: z.string().min(1),
        closed: z.boolean(),
      }),
    ),
  }),
  gstConfiguration: z.object({
    gstin: z.string().optional(),
    legalName: z.string().optional(),
    enabled: z.boolean(),
  }),
  status: z.nativeEnum(OperationalStatus),
  amenityIds: z.array(objectIdSchema).default([]),
});

export const floorSchema = z.object({
  locationId: objectIdSchema,
  buildingId: objectIdSchema.optional(),
  name: z.string().min(1),
  code: z.string().min(1),
  level: z.number().int(),
  status: z.nativeEnum(OperationalStatus),
});

export const amenitySchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  description: z.string().optional(),
});

export const cabinSchema = z.object({
  cabinNumber: z.string().min(1),
  name: z.string().min(1),
  locationId: objectIdSchema,
  buildingId: objectIdSchema.optional(),
  floorId: objectIdSchema,
  capacity: z.number().int().positive(),
  cabinType: z.nativeEnum(CabinType),
  areaSqFt: z.number().positive(),
  fullCabinMonthlyPricePaise: z.number().int().nonnegative(),
  perSeatMonthlyPricePaise: z.number().int().nonnegative(),
  amenityIds: z.array(objectIdSchema).default([]),
  images: z.array(z.string().url()).default([]),
  availableFrom: z.coerce.date().optional(),
  status: z.nativeEnum(OperationalStatus),
  internalNotes: z.string().optional(),
  seatLabels: z.array(z.string().min(1)).optional(),
});

export const cabinUpdateSchema = cabinSchema.partial().extend({
  safeCapacityReduction: z.boolean().default(false),
});
