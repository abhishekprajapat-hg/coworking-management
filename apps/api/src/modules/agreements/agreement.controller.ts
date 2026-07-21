import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import {
  activationSchema,
  agreementCreateSchema,
  agreementTransitionSchema,
  checklistSchema,
  prerequisiteConfigSchema,
  renewalSchema,
  signedDocumentSchema,
  terminationSchema,
} from "./agreement.validation.js";
import {
  activateAgreement,
  createAgreementFromQuotation,
  getAgreement,
  listAgreements,
  renewAgreement,
  terminateAgreement,
  transitionAgreement,
  updateChecklist,
  uploadSignedDocument,
  upsertPrerequisiteConfig,
} from "./agreement.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const listAgreementsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAgreements(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const getAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getAgreement(scope(request), param(request.params["agreementId"]))));
  } catch (error) {
    next(error);
  }
};

export const createAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createAgreementFromQuotation(
            scope(request),
            agreementCreateSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const transitionAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await transitionAgreement(
          scope(request),
          param(request.params["agreementId"]),
          agreementTransitionSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const uploadSignedDocumentController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await uploadSignedDocument(
            scope(request),
            param(request.params["agreementId"]),
            signedDocumentSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const activateAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await activateAgreement(
          scope(request),
          param(request.params["agreementId"]),
          activationSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const checklistController =
  (phase: "MOVE_IN" | "MOVE_OUT"): RequestHandler =>
  async (request, response, next) => {
    try {
      response.json(
        ok(
          await updateChecklist(
            scope(request),
            param(request.params["agreementId"]),
            phase,
            checklistSchema.parse(request.body),
            request,
          ),
        ),
      );
    } catch (error) {
      next(error);
    }
  };

export const renewAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await renewAgreement(
          scope(request),
          param(request.params["agreementId"]),
          renewalSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const terminateAgreementController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await terminateAgreement(
          scope(request),
          param(request.params["agreementId"]),
          terminationSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const prerequisiteConfigController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await upsertPrerequisiteConfig(
          scope(request),
          prerequisiteConfigSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};
