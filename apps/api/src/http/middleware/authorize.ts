import type { Permission } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";

export function requirePermission(permission: Permission): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth?.permissions.includes(permission)) {
      next(ApiError.forbidden(`Missing permission: ${permission}`));
      return;
    }

    next();
  };
}
