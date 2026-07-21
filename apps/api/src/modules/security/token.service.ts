import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import type { Request, Response } from "express";
import type { Permission, UserRole } from "@the-office-on-rent/shared";
import type { ApiEnv } from "../../config/env.js";
import { addDays, createOpaqueToken, hashToken } from "../../utils/crypto.js";
import { SessionModel } from "./security.models.js";

export type AccessTokenPayload = {
  sub: string;
  sid: string;
  email: string;
  roles: UserRole[];
  permissions: Permission[];
  operatorId?: string;
  locationIds: string[];
  tenantId?: string;
  isPlatformAdmin: boolean;
};

export type IssuedSession = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresAt: Date;
};

export function signAccessToken(payload: AccessTokenPayload, env: ApiEnv): string {
  return jwt.sign(payload, env.ACCESS_TOKEN_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: "the-office-on-rent-api",
    audience: "the-office-on-rent-web",
  });
}

export function verifyAccessToken(token: string, env: ApiEnv): AccessTokenPayload {
  return jwt.verify(token, env.ACCESS_TOKEN_SECRET, {
    issuer: "the-office-on-rent-api",
    audience: "the-office-on-rent-web",
  }) as AccessTokenPayload;
}

export async function createSession(
  payload: Omit<AccessTokenPayload, "sid">,
  env: ApiEnv,
  request: Request,
): Promise<IssuedSession> {
  const refreshToken = createOpaqueToken();
  const expiresAt = addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS);
  const session = await SessionModel.create({
    userId: new Types.ObjectId(payload.sub),
    operatorId: payload.operatorId ? new Types.ObjectId(payload.operatorId) : undefined,
    refreshTokenHash: hashToken(refreshToken),
    status: "ACTIVE",
    expiresAt,
    userAgent: request.get("user-agent"),
    ipAddress: request.ip,
  });
  const sessionId = session._id.toString();

  return {
    accessToken: signAccessToken({ ...payload, sid: sessionId }, env),
    refreshToken,
    sessionId,
    expiresAt,
  };
}

export function setRefreshCookie(response: Response, env: ApiEnv, refreshToken: string): void {
  response.cookie(env.REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  });
}

export function clearRefreshCookie(response: Response, env: ApiEnv): void {
  response.clearCookie(env.REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth",
  });
}
