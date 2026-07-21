import type { RequestHandler } from "express";
import { tenantRoles } from "@the-office-on-rent/shared";
import { Types } from "mongoose";
import { ApiError } from "../api-error.js";
import { OperatorModel } from "../../modules/security/security.models.js";

export const operatorScope: RequestHandler = async (request, _response, next) => {
  if (!request.auth) {
    next(ApiError.unauthorized());
    return;
  }

  const requestedOperatorId = request.get("x-admin-operator-id");

  if (requestedOperatorId && !request.auth.isPlatformAdmin) {
    next(ApiError.forbidden("Only platform administrators may select an operator context"));
    return;
  }

  if (
    requestedOperatorId &&
    (!Types.ObjectId.isValid(requestedOperatorId) ||
      !(await OperatorModel.exists({ _id: requestedOperatorId })))
  ) {
    next(ApiError.forbidden("Selected operator context is not available"));
    return;
  }

  request.scope = {
    operatorId: requestedOperatorId ?? request.auth.operatorId,
    locationIds: request.auth.locationIds,
    tenantId: request.auth.tenantId,
  };

  const routeOperatorId = request.params["operatorId"];

  if (
    routeOperatorId &&
    request.scope.operatorId &&
    routeOperatorId !== request.scope.operatorId &&
    !request.auth.isPlatformAdmin
  ) {
    next(ApiError.forbidden("Operator is outside the authenticated user scope"));
    return;
  }

  next();
};

export const locationScope: RequestHandler = (request, _response, next) => {
  const requestedLocationId = request.params["locationId"] ?? request.query["locationId"];

  if (
    typeof requestedLocationId === "string" &&
    request.auth &&
    !request.auth.isPlatformAdmin &&
    request.auth.locationIds.length > 0 &&
    !request.auth.locationIds.includes(requestedLocationId)
  ) {
    next(ApiError.forbidden("Location is outside the authenticated user scope"));
    return;
  }

  next();
};

export const denyTenantAdminSurfaces: RequestHandler = (request, _response, next) => {
  if (request.auth?.roles.some((role) => tenantRoles.includes(role))) {
    next(ApiError.forbidden("Tenant users cannot access operator administration"));
    return;
  }

  next();
};
