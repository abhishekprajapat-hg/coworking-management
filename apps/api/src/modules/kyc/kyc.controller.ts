import path from "node:path";
import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import {
  createDownloadToken,
  downloadDocument,
  getChecklist,
  listRequirements,
  reviewQueue,
  transitionSubmission,
  uploadDocument,
  upsertRequirement,
} from "./kyc.service.js";
import { requirementSchema, transitionSchema, uploadSchema } from "./kyc.validation.js";
import { LocalPrivateStorage } from "./storage.js";
import { ApiError } from "../../http/api-error.js";
import type { ApiEnv } from "../../config/env.js";

const storage = new LocalPrivateStorage(path.resolve(process.cwd(), ".private-storage"));
let downloadTokenSecret = process.env.ACCESS_TOKEN_SECRET ?? "development-download-token-secret";

export function configureKycControllers(env: ApiEnv) {
  downloadTokenSecret = env.ACCESS_TOKEN_SECRET;
}

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const listRequirementsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listRequirements(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const upsertRequirementController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await upsertRequirement(scope(request), requirementSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const checklistController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getChecklist(scope(request), param(request.params["tenantCompanyId"]))));
  } catch (error) {
    next(error);
  }
};

export const uploadController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await uploadDocument(
            scope(request),
            param(request.params["tenantCompanyId"]),
            uploadSchema.parse(request.body),
            storage,
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const transitionController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await transitionSubmission(
          scope(request),
          param(request.params["tenantCompanyId"]),
          transitionSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const reviewQueueController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await reviewQueue(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const downloadTokenController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await createDownloadToken(
          scope(request),
          param(request.params["tenantCompanyId"]),
          param(request.params["documentId"]),
          request,
          downloadTokenSecret,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const downloadController: RequestHandler = async (request, response, next) => {
  try {
    const result = await downloadDocument(
      scope(request),
      param(request.params["token"]),
      storage,
      request,
      downloadTokenSecret,
    );
    response.setHeader("content-type", result.mimeType);
    response.setHeader(
      "content-disposition",
      `attachment; filename="${result.fileName.replace(/"/g, "")}"`,
    );
    result.stream.pipe(response);
  } catch (error) {
    next(error);
  }
};
