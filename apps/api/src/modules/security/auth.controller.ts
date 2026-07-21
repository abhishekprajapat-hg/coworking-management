import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import {
  activateInvitation,
  adminSummary,
  changePassword,
  createInvitation,
  listSessions,
  login,
  logout,
  refreshSession,
  requestPasswordReset,
  resetPassword,
  revokeSession,
} from "./auth.service.js";
import {
  activateInvitationSchema,
  changePasswordSchema,
  emailSchema,
  invitationSchema,
  loginSchema,
  resetPasswordSchema,
} from "./auth.validation.js";
import { clearRefreshCookie, setRefreshCookie } from "./token.service.js";

export function loginController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      const input = loginSchema.parse(request.body);
      const result = await login(input, env, request, input.operatorId);
      setRefreshCookie(response, env, result.refreshToken);
      response.json(
        ok({
          accessToken: result.accessToken,
          expiresAt: result.expiresAt,
          user: result.user,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}

export function refreshController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      const refreshToken = request.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;

      if (!refreshToken) {
        throw ApiError.unauthorized("Refresh token is missing");
      }

      const result = await refreshSession(refreshToken, env);
      setRefreshCookie(response, env, result.refreshToken);
      response.json(ok({ accessToken: result.accessToken, expiresAt: result.expiresAt }));
    } catch (error) {
      clearRefreshCookie(response, env);
      next(error);
    }
  };
}

export function logoutController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      if (request.auth?.sessionId) {
        await logout(request.auth.sessionId);
      }
      clearRefreshCookie(response, env);
      response.json(ok({ loggedOut: true }));
    } catch (error) {
      next(error);
    }
  };
}

export function forgotPasswordController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      const input = emailSchema.parse(request.body);
      const token = await requestPasswordReset(input.email, env, request);
      response.json(
        ok({ accepted: true, resetToken: env.NODE_ENV === "production" ? undefined : token }),
      );
    } catch (error) {
      next(error);
    }
  };
}

export const resetPasswordController: RequestHandler = async (request, response, next) => {
  try {
    await resetPassword(resetPasswordSchema.parse(request.body), request);
    response.json(ok({ reset: true }));
  } catch (error) {
    next(error);
  }
};

export const changePasswordController: RequestHandler = async (request, response, next) => {
  try {
    if (!request.auth) {
      throw ApiError.unauthorized();
    }
    const input = changePasswordSchema.parse(request.body);
    await changePassword(request.auth.userId, input.currentPassword, input.newPassword, request);
    response.json(ok({ changed: true }));
  } catch (error) {
    next(error);
  }
};

export function createInvitationController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      const token = await createInvitation(invitationSchema.parse(request.body), env, request);
      response
        .status(201)
        .json(ok({ invitationToken: env.NODE_ENV === "production" ? undefined : token }));
    } catch (error) {
      next(error);
    }
  };
}

export const activateInvitationController: RequestHandler = async (request, response, next) => {
  try {
    await activateInvitation(activateInvitationSchema.parse(request.body), request);
    response.json(ok({ activated: true }));
  } catch (error) {
    next(error);
  }
};

export const listSessionsController: RequestHandler = async (request, response, next) => {
  try {
    if (!request.auth) {
      throw ApiError.unauthorized();
    }
    response.json(ok(await listSessions(request.auth.userId)));
  } catch (error) {
    next(error);
  }
};

export const revokeSessionController: RequestHandler = async (request, response, next) => {
  try {
    if (!request.auth) {
      throw ApiError.unauthorized();
    }
    const sessionId = request.params["sessionId"];
    await revokeSession(
      request.auth.userId,
      typeof sessionId === "string" ? sessionId : "",
      request,
    );
    response.json(ok({ revoked: true }));
  } catch (error) {
    next(error);
  }
};

export const adminSummaryController: RequestHandler = async (_request, response, next) => {
  try {
    response.json(ok(await adminSummary()));
  } catch (error) {
    next(error);
  }
};

export const scopedResourceProbeController: RequestHandler = (request, response) => {
  response.json(ok({ scope: request.scope }));
};
