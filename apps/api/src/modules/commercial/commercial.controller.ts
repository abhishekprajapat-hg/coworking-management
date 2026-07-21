import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import {
  allocationSchema,
  allocationTransitionSchema,
  availabilitySchema,
  quotationSchema,
  quotationTransitionSchema,
  reservationSchema,
  reservationTransitionSchema,
} from "./commercial.validation.js";
import {
  convertReservation,
  createAllocation,
  createQuotation,
  createReservation,
  generateQuotationPdf,
  getQuotation,
  listAllocations,
  listQuotations,
  listReservations,
  searchAvailability,
  transitionAllocation,
  transitionQuotation,
  transitionReservation,
} from "./commercial.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const availabilityController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await searchAvailability(scope(request), availabilitySchema.parse(request.query))),
    );
  } catch (error) {
    next(error);
  }
};

export const listQuotationsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listQuotations(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const createQuotationController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createQuotation(scope(request), quotationSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const getQuotationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getQuotation(scope(request), param(request.params["quotationId"]))));
  } catch (error) {
    next(error);
  }
};

export const transitionQuotationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await transitionQuotation(
          scope(request),
          param(request.params["quotationId"]),
          quotationTransitionSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const quotationPdfController: RequestHandler = async (request, response, next) => {
  try {
    const pdf = await generateQuotationPdf(scope(request), param(request.params["quotationId"]));
    response.setHeader("content-type", "application/pdf");
    response.setHeader("content-disposition", 'attachment; filename="quotation.pdf"');
    response.send(pdf);
  } catch (error) {
    next(error);
  }
};

export const listReservationsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listReservations(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const createReservationController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createReservation(scope(request), reservationSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const transitionReservationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await transitionReservation(
          scope(request),
          param(request.params["reservationId"]),
          reservationTransitionSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const convertReservationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await convertReservation(scope(request), param(request.params["reservationId"]), request)),
    );
  } catch (error) {
    next(error);
  }
};

export const listAllocationsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAllocations(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const createAllocationController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createAllocation(scope(request), allocationSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const transitionAllocationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await transitionAllocation(
          scope(request),
          param(request.params["allocationId"]),
          allocationTransitionSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};
