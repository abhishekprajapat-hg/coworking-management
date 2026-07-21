import type { RequestHandler } from "express";
import { doubleCsrf } from "csrf-csrf";
import type { ApiEnv } from "../../config/env.js";

export function createCsrfMiddleware(env: ApiEnv) {
  return doubleCsrf({
    getSecret: () => env.ACCESS_TOKEN_SECRET,
    getSessionIdentifier: (request) => request.ip ?? "anonymous",
    cookieName: env.CSRF_COOKIE_NAME,
    cookieOptions: {
      httpOnly: true,
      sameSite: "strict",
      secure: env.NODE_ENV === "production",
      path: "/api",
    },
    size: 32,
    ignoredMethods: ["GET", "HEAD", "OPTIONS"],
  });
}

export const csrfTokenRoute: RequestHandler = (request, response) => {
  response.json({ data: { csrfToken: request.csrfToken?.() }, error: null });
};
