import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import {
  additionalSpaceRequestSchema,
  moveOutRequestSchema,
  notificationPreferenceSchema,
  paymentReferenceSchema,
  portalCompanyUpdateSchema,
  portalMemberSchema,
  portalMemberUpdateSchema,
  seatAssignmentSchema,
} from "./portal.validation.js";
import {
  assignPortalSeat,
  createPortalMember,
  getNotificationPreferences,
  getTenantPortalDashboard,
  requestAdditionalSpace,
  requestMoveOut,
  submitPaymentReference,
  updateNotificationPreferences,
  updatePortalMember,
  updateTenantPortalCompany,
} from "./portal.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const tenantPortalDashboardController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getTenantPortalDashboard(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const tenantPortalCompanyUpdateController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response.json(
      ok(
        await updateTenantPortalCompany(
          scope(request),
          portalCompanyUpdateSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalMemberCreateController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createPortalMember(scope(request), portalMemberSchema.parse(request.body), request),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalMemberUpdateController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response.json(
      ok(
        await updatePortalMember(
          scope(request),
          param(request.params["memberId"]),
          portalMemberUpdateSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalSeatAssignmentController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await assignPortalSeat(scope(request), seatAssignmentSchema.parse(request.body), request),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalPaymentReferenceController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await submitPaymentReference(
            scope(request),
            paymentReferenceSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalAdditionalSpaceController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await requestAdditionalSpace(
            scope(request),
            additionalSpaceRequestSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const tenantPortalMoveOutController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await requestMoveOut(scope(request), moveOutRequestSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const notificationPreferencesController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response.json(ok(await getNotificationPreferences(scope(request), request)));
  } catch (error) {
    next(error);
  }
};

export const notificationPreferencesUpdateController: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    response.json(
      ok(
        await updateNotificationPreferences(
          scope(request),
          notificationPreferenceSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};
