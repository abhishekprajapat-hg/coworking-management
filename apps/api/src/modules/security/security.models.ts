import { Schema, model, type Types } from "mongoose";
import type { Permission, UserRole } from "@the-office-on-rent/shared";

export type UserStatus = "INVITED" | "ACTIVE" | "LOCKED" | "DISABLED";
export type SessionStatus = "ACTIVE" | "REVOKED" | "EXPIRED";
export type TokenPurpose = "PASSWORD_RESET" | "INVITATION";

export type UserDocument = {
  email: string;
  name: string;
  passwordHash?: string;
  status: UserStatus;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type OperatorDocument = {
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
};

export type OperatorMembershipDocument = {
  userId: Types.ObjectId;
  operatorId: Types.ObjectId;
  roleNames: UserRole[];
  locationIds: Types.ObjectId[];
  tenantId?: Types.ObjectId;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type RoleDocument = {
  name: UserRole;
  permissions: Permission[];
  system: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type PermissionDocument = {
  key: Permission;
  description: string;
  system: boolean;
};

export type SessionDocument = {
  userId: Types.ObjectId;
  operatorId?: Types.ObjectId;
  refreshTokenHash: string;
  previousRefreshTokenHash?: string;
  status: SessionStatus;
  expiresAt: Date;
  revokedAt?: Date;
  revokedReason?: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type SecurityTokenDocument = {
  userId: Types.ObjectId;
  tokenHash: string;
  purpose: TokenPurpose;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type AuditEventDocument = {
  actorUserId?: Types.ObjectId;
  targetUserId?: Types.ObjectId;
  operatorId?: Types.ObjectId;
  locationId?: Types.ObjectId;
  action: string;
  resourceType?: string;
  resourceId?: string;
  requestId?: string;
  metadata: Record<string, unknown>;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
};

const userSchema = new Schema<UserDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String },
    status: {
      type: String,
      enum: ["INVITED", "ACTIVE", "LOCKED", "DISABLED"],
      required: true,
      default: "INVITED",
    },
    failedLoginAttempts: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

const operatorSchema = new Schema<OperatorDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, unique: true, index: true },
  },
  { timestamps: true },
);

const operatorMembershipSchema = new Schema<OperatorMembershipDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    operatorId: { type: Schema.Types.ObjectId, ref: "Operator", required: true, index: true },
    roleNames: [{ type: String, required: true }],
    locationIds: [{ type: Schema.Types.ObjectId, required: true }],
    tenantId: { type: Schema.Types.ObjectId },
    isDefault: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

operatorMembershipSchema.index({ userId: 1, operatorId: 1 }, { unique: true });

const roleSchema = new Schema<RoleDocument>(
  {
    name: { type: String, required: true, unique: true },
    permissions: [{ type: String, required: true }],
    system: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

const permissionSchema = new Schema<PermissionDocument>({
  key: { type: String, required: true, unique: true },
  description: { type: String, required: true },
  system: { type: Boolean, required: true, default: true },
});

const sessionSchema = new Schema<SessionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    operatorId: { type: Schema.Types.ObjectId, ref: "Operator" },
    refreshTokenHash: { type: String, required: true, unique: true },
    previousRefreshTokenHash: { type: String },
    status: { type: String, enum: ["ACTIVE", "REVOKED", "EXPIRED"], required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    revokedReason: { type: String },
    userAgent: { type: String },
    ipAddress: { type: String },
  },
  { timestamps: true },
);

const securityTokenSchema = new Schema<SecurityTokenDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    purpose: { type: String, enum: ["PASSWORD_RESET", "INVITATION"], required: true },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
  },
  { timestamps: true },
);

const auditEventSchema = new Schema<AuditEventDocument>({
  actorUserId: { type: Schema.Types.ObjectId, ref: "User" },
  targetUserId: { type: Schema.Types.ObjectId, ref: "User" },
  operatorId: { type: Schema.Types.ObjectId, ref: "Operator" },
  locationId: { type: Schema.Types.ObjectId, ref: "Location", index: true },
  action: { type: String, required: true, index: true },
  resourceType: { type: String, index: true },
  resourceId: { type: String, index: true },
  requestId: { type: String, index: true },
  metadata: { type: Schema.Types.Mixed, required: true, default: {} },
  before: { type: Schema.Types.Mixed },
  after: { type: Schema.Types.Mixed },
  ipAddress: { type: String },
  userAgent: { type: String },
  createdAt: { type: Date, required: true, default: Date.now },
});
auditEventSchema.index({ operatorId: 1, createdAt: -1 });
auditEventSchema.index({ operatorId: 1, action: 1, createdAt: -1 });

export const UserModel = model<UserDocument>("User", userSchema);
export const OperatorModel = model<OperatorDocument>("Operator", operatorSchema);
export const OperatorMembershipModel = model<OperatorMembershipDocument>(
  "OperatorMembership",
  operatorMembershipSchema,
);
export const RoleModel = model<RoleDocument>("Role", roleSchema);
export const PermissionModel = model<PermissionDocument>("Permission", permissionSchema);
export const SessionModel = model<SessionDocument>("Session", sessionSchema);
export const SecurityTokenModel = model<SecurityTokenDocument>(
  "SecurityToken",
  securityTokenSchema,
);
export const AuditEventModel = model<AuditEventDocument>("AuditEvent", auditEventSchema);
