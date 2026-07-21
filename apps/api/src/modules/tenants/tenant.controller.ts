import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import {
  archiveMember,
  archiveTenant,
  createMember,
  createTenant,
  getTenant,
  inviteCompanyContact,
  inviteMember,
  listTenants,
  previewTenantCsv,
  updateMember,
  updateTenant,
} from "./tenant.service.js";
import {
  csvPreviewSchema,
  tenantCompanySchema,
  tenantCompanyUpdateSchema,
  tenantMemberSchema,
  tenantMemberUpdateSchema,
  tenantQuerySchema,
} from "./tenant.validation.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const listTenantsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listTenants(scope(request), tenantQuerySchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};

export const getTenantController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getTenant(scope(request), param(request.params["tenantCompanyId"]))));
  } catch (error) {
    next(error);
  }
};

export const createTenantController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createTenant(scope(request), tenantCompanySchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const updateTenantController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateTenant(
          scope(request),
          param(request.params["tenantCompanyId"]),
          tenantCompanyUpdateSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const archiveTenantController: RequestHandler = async (request, response, next) => {
  try {
    await archiveTenant(scope(request), param(request.params["tenantCompanyId"]), request);
    response.json(ok({ archived: true }));
  } catch (error) {
    next(error);
  }
};

export const createMemberController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createMember(
            scope(request),
            param(request.params["tenantCompanyId"]),
            tenantMemberSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const updateMemberController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateMember(
          scope(request),
          param(request.params["tenantCompanyId"]),
          param(request.params["memberId"]),
          tenantMemberUpdateSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const archiveMemberController: RequestHandler = async (request, response, next) => {
  try {
    await archiveMember(
      scope(request),
      param(request.params["tenantCompanyId"]),
      param(request.params["memberId"]),
      request,
    );
    response.json(ok({ archived: true }));
  } catch (error) {
    next(error);
  }
};

export function inviteContactController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      response.json(
        ok(
          await inviteCompanyContact(
            scope(request),
            param(request.params["tenantCompanyId"]),
            env,
            request,
          ),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}

export function inviteMemberController(env: ApiEnv): RequestHandler {
  return async (request, response, next) => {
    try {
      response.json(
        ok(
          await inviteMember(
            scope(request),
            param(request.params["tenantCompanyId"]),
            param(request.params["memberId"]),
            env,
            request,
          ),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}

export const csvPreviewController: RequestHandler = (request, response, next) => {
  try {
    response.json(ok(previewTenantCsv(csvPreviewSchema.parse(request.body))));
  } catch (error) {
    next(error);
  }
};
