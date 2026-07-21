import { z } from "zod";
import {
  CommunicationMethod,
  TenantCompanyStatus,
  TenantCompanyType,
  TenantMemberAccessStatus,
} from "@the-office-on-rent/shared";

const addressSchema = z.object({
  line1: z.string().min(1),
  line2: z.string().optional(),
  city: z.string().min(1),
  state: z.string().min(1),
  postalCode: z.string().min(1),
  country: z.string().default("India"),
});

const contactSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(6),
});

export const tenantQuerySchema = z.object({
  q: z.string().optional(),
  status: z.nativeEnum(TenantCompanyStatus).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  includeArchived: z.coerce.boolean().default(false),
});

export const tenantCompanySchema = z.object({
  legalName: z.string().min(1),
  displayName: z.string().min(1),
  companyType: z.nativeEnum(TenantCompanyType),
  authorizedContact: contactSchema,
  billingContact: contactSchema,
  email: z.string().email(),
  phone: z.string().min(6),
  pan: z.string().optional(),
  gstin: z.string().optional(),
  cin: z.string().optional(),
  registeredAddress: addressSchema,
  billingAddress: addressSchema,
  industry: z.string().optional(),
  status: z.nativeEnum(TenantCompanyStatus),
  notes: z.string().optional(),
  preferredCommunicationMethod: z.nativeEnum(CommunicationMethod),
});

export const tenantCompanyUpdateSchema = tenantCompanySchema.partial();

export const tenantMemberSchema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(6),
  employeeIdentifier: z.string().optional(),
  designation: z.string().optional(),
  emergencyContact: contactSchema.optional(),
  accessStatus: z.nativeEnum(TenantMemberAccessStatus).default(TenantMemberAccessStatus.Active),
  joinDate: z.coerce.date().optional(),
  exitDate: z.coerce.date().optional(),
  userId: z.string().optional(),
});

export const tenantMemberUpdateSchema = tenantMemberSchema.partial();

export const csvPreviewSchema = z.object({
  csv: z.string().min(1),
});
