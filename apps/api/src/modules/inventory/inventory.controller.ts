import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import {
  amenitySchema,
  cabinSchema,
  cabinUpdateSchema,
  floorSchema,
  locationSchema,
  paginationSchema,
} from "./inventory.validation.js";
import {
  archiveCabin,
  archiveLocation,
  createAmenity,
  createCabin,
  createFloor,
  createLocation,
  getCabin,
  listAmenities,
  listAvailableCabins,
  listCabins,
  listFloors,
  listLocations,
  updateCabin,
} from "./inventory.service.js";
import { ApiError } from "../../http/api-error.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) {
    throw ApiError.forbidden("Scoped request is required");
  }
  return request.scope;
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export const listLocationsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listLocations(scope(request), paginationSchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};

export const createLocationController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(ok(await createLocation(scope(request), locationSchema.parse(request.body), request)));
  } catch (error) {
    next(error);
  }
};

export const archiveLocationController: RequestHandler = async (request, response, next) => {
  try {
    await archiveLocation(scope(request), param(request.params["locationId"]), request);
    response.json(ok({ archived: true }));
  } catch (error) {
    next(error);
  }
};

export const listFloorsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listFloors(scope(request), paginationSchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};

export const createFloorController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(ok(await createFloor(scope(request), floorSchema.parse(request.body), request)));
  } catch (error) {
    next(error);
  }
};

export const listAmenitiesController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAmenities(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const createAmenityController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(ok(await createAmenity(scope(request), amenitySchema.parse(request.body), request)));
  } catch (error) {
    next(error);
  }
};

export const listCabinsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listCabins(scope(request), paginationSchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};

export const listAvailableCabinsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await listAvailableCabins(scope(request), paginationSchema.parse(request.query))),
    );
  } catch (error) {
    next(error);
  }
};

export const getCabinController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await getCabin(scope(request), param(request.params["cabinId"]))));
  } catch (error) {
    next(error);
  }
};

export const createCabinController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(ok(await createCabin(scope(request), cabinSchema.parse(request.body), request)));
  } catch (error) {
    next(error);
  }
};

export const updateCabinController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateCabin(
          scope(request),
          param(request.params["cabinId"]),
          cabinUpdateSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const archiveCabinController: RequestHandler = async (request, response, next) => {
  try {
    await archiveCabin(scope(request), param(request.params["cabinId"]), request);
    response.json(ok({ archived: true }));
  } catch (error) {
    next(error);
  }
};
