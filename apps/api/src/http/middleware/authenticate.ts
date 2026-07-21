import type { RequestHandler } from "express";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../api-error.js";
import { verifyAccessToken } from "../../modules/security/token.service.js";

export function authenticate(env: ApiEnv): RequestHandler {
  return (request, _response, next) => {
    const authorization = request.get("authorization");
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : undefined;

    if (!token) {
      next(ApiError.unauthorized());
      return;
    }

    try {
      const payload = verifyAccessToken(token, env);
      request.auth = {
        userId: payload.sub,
        email: payload.email,
        sessionId: payload.sid,
        roles: payload.roles,
        permissions: payload.permissions,
        operatorId: payload.operatorId,
        locationIds: payload.locationIds,
        tenantId: payload.tenantId,
        isPlatformAdmin: payload.isPlatformAdmin,
      };
      next();
    } catch (_error) {
      next(ApiError.unauthorized("Access token is invalid or expired"));
    }
  };
}
