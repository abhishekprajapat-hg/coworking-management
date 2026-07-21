import { Types } from "mongoose";
import { UserRole, type UserRole as UserRoleType } from "@the-office-on-rent/shared";
import type { Request } from "express";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import { addDays, addMinutes, createOpaqueToken, hashToken } from "../../utils/crypto.js";
import { recordAuditEvent } from "./audit.service.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import { resolvePermissions } from "./rbac.service.js";
import {
  OperatorMembershipModel,
  OperatorModel,
  SecurityTokenModel,
  SessionModel,
  UserModel,
} from "./security.models.js";
import { createSession, signAccessToken, type IssuedSession } from "./token.service.js";

const publicUserFields = "email name status failedLoginAttempts lockedUntil lastLoginAt";

type LoginInput = {
  email: string;
  password: string;
};

type ActivateInput = {
  token: string;
  name: string;
  password: string;
};

type ResetPasswordInput = {
  token: string;
  password: string;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function resolveMembershipContext(userId: string, requestedOperatorId?: string) {
  const memberships = await OperatorMembershipModel.find({
    userId: new Types.ObjectId(userId),
  }).lean();
  const isPlatformAdmin = memberships.some((membership) =>
    membership.roleNames.includes(UserRole.PlatformSuperAdmin),
  );
  const selected =
    requestedOperatorId && isPlatformAdmin
      ? memberships.find((membership) => membership.operatorId.toString() === requestedOperatorId)
      : (memberships.find((membership) => membership.isDefault) ?? memberships[0]);

  if (!selected) {
    throw ApiError.forbidden("User is not assigned to an operator");
  }

  const permissions = await resolvePermissions(selected.roleNames);

  return {
    operatorId: selected.operatorId.toString(),
    locationIds: selected.locationIds.map((locationId) => locationId.toString()),
    tenantId: selected.tenantId?.toString(),
    roles: selected.roleNames,
    permissions,
    isPlatformAdmin,
  };
}

async function createLoginPayload(userId: string, email: string, requestedOperatorId?: string) {
  const context = await resolveMembershipContext(userId, requestedOperatorId);

  return {
    sub: userId,
    email,
    roles: context.roles,
    permissions: context.permissions,
    operatorId: context.operatorId,
    locationIds: context.locationIds,
    tenantId: context.tenantId,
    isPlatformAdmin: context.isPlatformAdmin,
  };
}

export async function login(
  input: LoginInput,
  env: ApiEnv,
  request: Request,
  requestedOperatorId?: string,
): Promise<IssuedSession & { user: Record<string, unknown> }> {
  const email = normalizeEmail(input.email);
  const user = await UserModel.findOne({ email }).select(`passwordHash ${publicUserFields}`);

  if (!user) {
    throw ApiError.unauthorized("Invalid email or password");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAuditEvent({
      request,
      action: "auth.login_locked",
      targetUserId: user._id.toString(),
    });
    throw ApiError.tooManyRequests("Account is temporarily locked");
  }

  if (user.status !== "ACTIVE" || !user.passwordHash) {
    throw ApiError.unauthorized("User is not active");
  }

  const isValidPassword = await verifyPassword(user.passwordHash, input.password);

  if (!isValidPassword) {
    const failedLoginAttempts = user.failedLoginAttempts + 1;
    const lockedUntil =
      failedLoginAttempts >= env.LOGIN_MAX_ATTEMPTS
        ? addMinutes(new Date(), env.LOGIN_LOCKOUT_MINUTES)
        : undefined;

    await UserModel.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts, lockedUntil, status: lockedUntil ? "LOCKED" : user.status } },
    );
    await recordAuditEvent({
      request,
      action: "auth.login_failed",
      targetUserId: user._id.toString(),
    });

    if (lockedUntil) {
      throw ApiError.tooManyRequests("Account is temporarily locked");
    }

    throw ApiError.unauthorized("Invalid email or password");
  }

  await UserModel.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        status: "ACTIVE",
        lastLoginAt: new Date(),
      },
    },
  );

  const session = await createSession(
    await createLoginPayload(user._id.toString(), user.email, requestedOperatorId),
    env,
    request,
  );
  await recordAuditEvent({
    request,
    action: "auth.login_success",
    actorUserId: user._id.toString(),
    operatorId: session.sessionId,
  });

  return {
    ...session,
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      status: "ACTIVE",
    },
  };
}

export async function refreshSession(refreshToken: string, env: ApiEnv): Promise<IssuedSession> {
  const incomingHash = hashToken(refreshToken);
  const session = await SessionModel.findOne({
    $or: [{ refreshTokenHash: incomingHash }, { previousRefreshTokenHash: incomingHash }],
  });

  if (!session) {
    throw ApiError.unauthorized("Refresh session was not found");
  }

  if (
    session.status !== "ACTIVE" ||
    session.expiresAt <= new Date() ||
    session.previousRefreshTokenHash === incomingHash
  ) {
    await SessionModel.updateOne(
      { _id: session._id },
      {
        $set: { status: "REVOKED", revokedAt: new Date(), revokedReason: "refresh_reuse_detected" },
      },
    );
    throw ApiError.unauthorized("Refresh token was revoked");
  }

  const user = await UserModel.findById(session.userId).lean();

  if (!user || user.status !== "ACTIVE") {
    throw ApiError.unauthorized("User is not active");
  }

  const newRefreshToken = createOpaqueToken();
  const payload = await createLoginPayload(
    user._id.toString(),
    user.email,
    session.operatorId?.toString(),
  );

  session.previousRefreshTokenHash = session.refreshTokenHash;
  session.refreshTokenHash = hashToken(newRefreshToken);
  await session.save();

  return {
    accessToken: signAccessToken({ ...payload, sid: session._id.toString() }, env),
    refreshToken: newRefreshToken,
    sessionId: session._id.toString(),
    expiresAt: session.expiresAt,
  };
}

export async function logout(sessionId: string): Promise<void> {
  await SessionModel.updateOne(
    { _id: new Types.ObjectId(sessionId) },
    { $set: { status: "REVOKED", revokedAt: new Date(), revokedReason: "logout" } },
  );
}

export async function requestPasswordReset(
  email: string,
  env: ApiEnv,
  request: Request,
): Promise<string | null> {
  const user = await UserModel.findOne({ email: normalizeEmail(email) });

  if (!user) {
    return null;
  }

  const token = createOpaqueToken();
  await SecurityTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(token),
    purpose: "PASSWORD_RESET",
    expiresAt: addMinutes(new Date(), env.PASSWORD_RESET_TTL_MINUTES),
  });
  await recordAuditEvent({
    request,
    action: "auth.password_reset_requested",
    targetUserId: user._id.toString(),
  });

  return token;
}

export async function resetPassword(input: ResetPasswordInput, request?: Request): Promise<void> {
  const token = await SecurityTokenModel.findOne({
    tokenHash: hashToken(input.token),
    purpose: "PASSWORD_RESET",
    consumedAt: undefined,
    expiresAt: { $gt: new Date() },
  });

  if (!token) {
    throw ApiError.badRequest("Password reset token is invalid or expired");
  }

  await UserModel.updateOne(
    { _id: token.userId },
    {
      $set: {
        passwordHash: await hashPassword(input.password),
        status: "ACTIVE",
        failedLoginAttempts: 0,
        lockedUntil: undefined,
      },
    },
  );
  token.consumedAt = new Date();
  await token.save();
  await SessionModel.updateMany(
    { userId: token.userId, status: "ACTIVE" },
    { $set: { status: "REVOKED", revokedAt: new Date(), revokedReason: "password_reset" } },
  );
  await recordAuditEvent({
    request,
    action: "auth.password_reset_completed",
    targetUserId: token.userId.toString(),
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  request: Request,
): Promise<void> {
  const user = await UserModel.findById(userId).select("passwordHash");

  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, currentPassword))) {
    throw ApiError.unauthorized("Current password is incorrect");
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  await recordAuditEvent({ request, action: "auth.password_changed", actorUserId: userId });
}

export async function createInvitation(
  input: {
    email: string;
    name: string;
    operatorId: string;
    roleNames: UserRoleType[];
    locationIds?: string[];
    tenantId?: string;
  },
  env: ApiEnv,
  request: Request,
): Promise<string> {
  const operator = await OperatorModel.findById(input.operatorId).lean();

  if (!operator) {
    throw ApiError.notFound("Operator not found");
  }

  const user = await UserModel.findOneAndUpdate(
    { email: normalizeEmail(input.email) },
    { $setOnInsert: { name: input.name, email: normalizeEmail(input.email), status: "INVITED" } },
    { new: true, upsert: true },
  );

  await OperatorMembershipModel.findOneAndUpdate(
    { userId: user._id, operatorId: operator._id },
    {
      $set: {
        roleNames: input.roleNames,
        locationIds: (input.locationIds ?? []).map((id) => new Types.ObjectId(id)),
        tenantId: input.tenantId ? new Types.ObjectId(input.tenantId) : undefined,
        isDefault: true,
      },
    },
    { upsert: true },
  );

  const token = createOpaqueToken();
  await SecurityTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(token),
    purpose: "INVITATION",
    expiresAt: addDays(new Date(), env.INVITATION_TTL_DAYS),
  });
  await recordAuditEvent({
    request,
    action: "auth.invitation_created",
    actorUserId: request.auth?.userId,
    targetUserId: user._id.toString(),
    operatorId: operator._id.toString(),
  });

  return token;
}

export async function activateInvitation(input: ActivateInput, request?: Request): Promise<void> {
  const token = await SecurityTokenModel.findOne({
    tokenHash: hashToken(input.token),
    purpose: "INVITATION",
    consumedAt: undefined,
    expiresAt: { $gt: new Date() },
  });

  if (!token) {
    throw ApiError.badRequest("Invitation token is invalid or expired");
  }

  await UserModel.updateOne(
    { _id: token.userId },
    {
      $set: {
        name: input.name,
        passwordHash: await hashPassword(input.password),
        status: "ACTIVE",
      },
    },
  );
  token.consumedAt = new Date();
  await token.save();
  await recordAuditEvent({
    request,
    action: "auth.invitation_accepted",
    targetUserId: token.userId.toString(),
  });
}

export async function listSessions(userId: string) {
  const sessions = await SessionModel.find({ userId: new Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .lean();

  return sessions.map((session) => ({
    id: session._id.toString(),
    status: session.status,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
    createdAt: session.createdAt,
  }));
}

export async function revokeSession(
  actorUserId: string,
  sessionId: string,
  request: Request,
): Promise<void> {
  const session = await SessionModel.findOneAndUpdate(
    { _id: new Types.ObjectId(sessionId) },
    { $set: { status: "REVOKED", revokedAt: new Date(), revokedReason: "manual_revoke" } },
    { new: true },
  );

  if (!session) {
    throw ApiError.notFound("Session not found");
  }

  await recordAuditEvent({
    request,
    action: "auth.session_revoked",
    actorUserId,
    targetUserId: session.userId.toString(),
  });
}

export async function adminSummary() {
  const [users, roles, permissions] = await Promise.all([
    UserModel.find().select(publicUserFields).lean(),
    import("./security.models.js").then(({ RoleModel }) => RoleModel.find().lean()),
    import("./security.models.js").then(({ PermissionModel }) => PermissionModel.find().lean()),
  ]);

  return {
    users: users.map((user) => ({ id: user._id.toString(), ...user })),
    roles,
    permissions,
  };
}
