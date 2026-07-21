import { z } from "zod";
import { UserRole } from "@the-office-on-rent/shared";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  operatorId: z.string().optional(),
});

export const emailSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(10),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10),
});

export const invitationSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  operatorId: z.string().min(1),
  roleNames: z.array(z.nativeEnum(UserRole)).min(1),
  locationIds: z.array(z.string().min(1)).optional(),
  tenantId: z.string().optional(),
});

export const activateInvitationSchema = z.object({
  token: z.string().min(16),
  name: z.string().min(1),
  password: z.string().min(10),
});
