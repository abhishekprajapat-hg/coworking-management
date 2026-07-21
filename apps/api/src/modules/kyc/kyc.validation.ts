import { z } from "zod";
import { KycRequirementType, KycState } from "@the-office-on-rent/shared";

export const requirementSchema = z.object({
  code: z.nativeEnum(KycRequirementType),
  label: z.string().min(1),
  description: z.string().optional(),
  required: z.boolean().default(true),
  appliesTo: z.enum(["COMPANY", "MEMBER", "BOTH"]).default("COMPANY"),
  allowedExtensions: z.array(z.string()).default([".pdf", ".png", ".jpg", ".jpeg"]),
  allowedMimeTypes: z.array(z.string()).default(["application/pdf", "image/png", "image/jpeg"]),
  maxFileSizeBytes: z.number().int().positive().default(5_000_000),
  expiresAfterDays: z.number().int().positive().optional(),
  active: z.boolean().default(true),
});

export const uploadSchema = z.object({
  requirementId: z.string().min(1),
  fileName: z.string().min(1),
  contentBase64: z.string().min(1),
  expiryDate: z.coerce.date().optional(),
});

export const transitionSchema = z.object({
  state: z.nativeEnum(KycState),
  remarks: z.string().optional(),
  assignedReviewerUserId: z.string().optional(),
});
