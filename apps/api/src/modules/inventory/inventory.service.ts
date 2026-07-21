import { Types } from "mongoose";
import { OperationalStatus } from "@the-office-on-rent/shared";
import { ApiError } from "../../http/api-error.js";
import { recordAuditEvent } from "../security/audit.service.js";
import {
  AmenityModel,
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
  type CabinDocument,
} from "./inventory.models.js";
import type { z } from "zod";
import type {
  amenitySchema,
  cabinSchema,
  cabinUpdateSchema,
  floorSchema,
  locationSchema,
  paginationSchema,
} from "./inventory.validation.js";
import type { Request } from "express";

type Scope = NonNullable<Express.Request["scope"]>;
type Pagination = z.infer<typeof paginationSchema>;
type LocationInput = z.infer<typeof locationSchema>;
type FloorInput = z.infer<typeof floorSchema>;
type AmenityInput = z.infer<typeof amenitySchema>;
type CabinInput = z.infer<typeof cabinSchema>;
type CabinUpdateInput = z.infer<typeof cabinUpdateSchema>;

function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid identifier");
  }
  return new Types.ObjectId(id);
}

function requireOperator(scope: Scope): string {
  if (!scope.operatorId) {
    throw ApiError.forbidden("Operator scope is required");
  }
  return scope.operatorId;
}

function assertLocationAllowed(scope: Scope, locationId: string): void {
  if (scope.locationIds.length > 0 && !scope.locationIds.includes(locationId)) {
    throw ApiError.forbidden("Location is outside authenticated scope");
  }
}

function serialize(document: { _id: Types.ObjectId; [key: string]: unknown }) {
  const { _id, __v: _version, ...rest } = document;
  const output = { ...rest, id: _id.toString() };
  return output;
}

function listQuery(scope: Scope, pagination: Pagination) {
  const operatorId = oid(requireOperator(scope));
  const query: Record<string, unknown> = { operatorId };

  if (!pagination.includeArchived) {
    query.archivedAt = { $exists: false };
  }

  if (pagination.status) {
    query.status = pagination.status;
  }

  if (pagination.locationId) {
    assertLocationAllowed(scope, pagination.locationId);
    query.locationId = oid(pagination.locationId);
  } else if (scope.locationIds.length > 0) {
    query.locationId = { $in: scope.locationIds.map(oid) };
  }

  if (pagination.floorId) {
    query.floorId = oid(pagination.floorId);
  }

  if (pagination.q) {
    query.$or = [
      { name: { $regex: pagination.q, $options: "i" } },
      { code: { $regex: pagination.q, $options: "i" } },
      { cabinNumber: { $regex: pagination.q, $options: "i" } },
    ];
  }

  return query;
}

function generateSeatLabels(cabinNumber: string, capacity: number, customLabels?: string[]) {
  const labels = customLabels?.length
    ? customLabels
    : Array.from({ length: capacity }, (_value, index) => `${cabinNumber}-${index + 1}`);
  const unique = new Set(labels.map((label) => label.trim().toUpperCase()));

  if (unique.size !== labels.length) {
    throw ApiError.badRequest("Seat labels must be unique within a cabin");
  }

  if (labels.length !== capacity) {
    throw ApiError.badRequest("Seat label count must match cabin capacity");
  }

  return labels;
}

async function assertParentAvailability(operatorId: string, locationId: string, floorId?: string) {
  const location = await LocationModel.findOne({
    _id: oid(locationId),
    operatorId: oid(operatorId),
    archivedAt: { $exists: false },
  }).lean();

  if (!location || location.status !== OperationalStatus.Active) {
    throw ApiError.badRequest("Archived or inactive locations cannot be used for availability");
  }

  if (floorId) {
    const floor = await FloorModel.findOne({
      _id: oid(floorId),
      operatorId: oid(operatorId),
      locationId: oid(locationId),
      archivedAt: { $exists: false },
    }).lean();

    if (!floor || floor.status !== OperationalStatus.Active) {
      throw ApiError.badRequest("Archived or inactive floors cannot be used for availability");
    }
  }
}

export async function listLocations(scope: Scope, pagination: Pagination) {
  const query = listQuery(scope, pagination);
  delete query["locationId"];
  const [items, total] = await Promise.all([
    LocationModel.find(query)
      .sort({ [pagination.sort ?? "name"]: pagination.order === "desc" ? -1 : 1 })
      .skip((pagination.page - 1) * pagination.limit)
      .limit(pagination.limit)
      .lean(),
    LocationModel.countDocuments(query),
  ]);

  return { items: items.map(serialize), total, page: pagination.page, limit: pagination.limit };
}

export async function createLocation(scope: Scope, input: LocationInput, request: Request) {
  const operatorId = requireOperator(scope);
  const location = await LocationModel.create({ ...input, operatorId: oid(operatorId) });
  await recordAuditEvent({
    request,
    action: "inventory.location_created",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { locationId: location._id.toString() },
  });
  return serialize(location.toObject());
}

export async function archiveLocation(scope: Scope, locationId: string, request: Request) {
  const operatorId = requireOperator(scope);
  assertLocationAllowed(scope, locationId);
  await LocationModel.updateOne(
    { _id: oid(locationId), operatorId: oid(operatorId) },
    { $set: { archivedAt: new Date(), status: OperationalStatus.Inactive } },
  );
  await recordAuditEvent({
    request,
    action: "inventory.location_archived",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { locationId },
  });
}

export async function listFloors(scope: Scope, pagination: Pagination) {
  const query = listQuery(scope, pagination);
  const [items, total] = await Promise.all([
    FloorModel.find(query)
      .sort({ level: 1 })
      .skip((pagination.page - 1) * pagination.limit)
      .limit(pagination.limit)
      .lean(),
    FloorModel.countDocuments(query),
  ]);

  return { items: items.map(serialize), total, page: pagination.page, limit: pagination.limit };
}

export async function createFloor(scope: Scope, input: FloorInput, request: Request) {
  const operatorId = requireOperator(scope);
  assertLocationAllowed(scope, input.locationId);
  await assertParentAvailability(operatorId, input.locationId);
  const floor = await FloorModel.create({ ...input, operatorId: oid(operatorId) });
  await recordAuditEvent({
    request,
    action: "inventory.floor_created",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { floorId: floor._id.toString(), locationId: input.locationId },
  });
  return serialize(floor.toObject());
}

export async function listAmenities(scope: Scope) {
  const operatorId = requireOperator(scope);
  const items = await AmenityModel.find({
    operatorId: oid(operatorId),
    archivedAt: { $exists: false },
  })
    .sort({ name: 1 })
    .lean();

  return items.map(serialize);
}

export async function createAmenity(scope: Scope, input: AmenityInput, request: Request) {
  const operatorId = requireOperator(scope);
  const amenity = await AmenityModel.create({ ...input, operatorId: oid(operatorId) });
  await recordAuditEvent({
    request,
    action: "inventory.amenity_created",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { amenityId: amenity._id.toString() },
  });
  return serialize(amenity.toObject());
}

export async function listCabins(scope: Scope, pagination: Pagination) {
  const query = listQuery(scope, pagination);
  const [items, total] = await Promise.all([
    CabinModel.find(query)
      .sort({ [pagination.sort ?? "cabinNumber"]: pagination.order === "desc" ? -1 : 1 })
      .skip((pagination.page - 1) * pagination.limit)
      .limit(pagination.limit)
      .lean(),
    CabinModel.countDocuments(query),
  ]);

  return { items: items.map(serialize), total, page: pagination.page, limit: pagination.limit };
}

export async function getCabin(scope: Scope, cabinId: string) {
  const operatorId = requireOperator(scope);
  const cabin = await CabinModel.findOne({ _id: oid(cabinId), operatorId: oid(operatorId) }).lean();

  if (!cabin) {
    throw ApiError.notFound("Cabin not found");
  }

  assertLocationAllowed(scope, cabin.locationId.toString());
  const seats = await SeatModel.find({ cabinId: cabin._id, operatorId: oid(operatorId) })
    .sort({ label: 1 })
    .lean();

  return { ...serialize(cabin), seats: seats.map(serialize) };
}

async function createSeats(cabin: CabinDocument & { _id: Types.ObjectId }, labels: string[]) {
  await SeatModel.insertMany(
    labels.map((label) => ({
      operatorId: cabin.operatorId,
      locationId: cabin.locationId,
      floorId: cabin.floorId,
      cabinId: cabin._id,
      label,
      status: cabin.status,
    })),
  );
}

export async function createCabin(scope: Scope, input: CabinInput, request: Request) {
  const operatorId = requireOperator(scope);
  assertLocationAllowed(scope, input.locationId);
  await assertParentAvailability(operatorId, input.locationId, input.floorId);
  const existingCabin = await CabinModel.exists({
    operatorId: oid(operatorId),
    locationId: oid(input.locationId),
    floorId: oid(input.floorId),
    cabinNumber: input.cabinNumber,
  });

  if (existingCabin) {
    throw ApiError.conflict("Cabin number must be unique within a location and floor");
  }

  const labels = generateSeatLabels(input.cabinNumber, input.capacity, input.seatLabels);
  const cabin = await CabinModel.create({ ...input, operatorId: oid(operatorId) });
  await createSeats(cabin, labels);
  await recordAuditEvent({
    request,
    action: "inventory.cabin_created",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { cabinId: cabin._id.toString(), capacity: input.capacity },
  });
  return getCabin(scope, cabin._id.toString());
}

export async function updateCabin(
  scope: Scope,
  cabinId: string,
  input: CabinUpdateInput,
  request: Request,
) {
  const operatorId = requireOperator(scope);
  const cabin = await CabinModel.findOne({ _id: oid(cabinId), operatorId: oid(operatorId) });

  if (!cabin) {
    throw ApiError.notFound("Cabin not found");
  }

  assertLocationAllowed(scope, cabin.locationId.toString());
  const existingSeatCount = await SeatModel.countDocuments({
    cabinId: cabin._id,
    archivedAt: { $exists: false },
  });

  if (
    typeof input.capacity === "number" &&
    input.capacity < existingSeatCount &&
    !input.safeCapacityReduction
  ) {
    throw ApiError.badRequest(
      "Capacity cannot be smaller than existing seat count without safe operation",
    );
  }

  const update: Record<string, unknown> = { ...input };
  delete update["safeCapacityReduction"];
  delete update["seatLabels"];
  Object.assign(cabin, update);
  await cabin.save();

  if (typeof input.capacity === "number" && input.capacity > existingSeatCount) {
    const labels = generateSeatLabels(cabin.cabinNumber, input.capacity - existingSeatCount).map(
      (_label, index) => `${cabin.cabinNumber}-${existingSeatCount + index + 1}`,
    );
    await createSeats(cabin, labels);
  }

  await recordAuditEvent({
    request,
    action: "inventory.cabin_updated",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { cabinId },
  });
  return getCabin(scope, cabinId);
}

export async function archiveCabin(scope: Scope, cabinId: string, request: Request) {
  const operatorId = requireOperator(scope);
  const cabin = await CabinModel.findOne({ _id: oid(cabinId), operatorId: oid(operatorId) });

  if (!cabin) {
    throw ApiError.notFound("Cabin not found");
  }

  assertLocationAllowed(scope, cabin.locationId.toString());
  await CabinModel.updateOne(
    { _id: cabin._id },
    { $set: { archivedAt: new Date(), status: OperationalStatus.Inactive } },
  );
  await SeatModel.updateMany(
    { cabinId: cabin._id },
    { $set: { archivedAt: new Date(), status: OperationalStatus.Inactive } },
  );
  await recordAuditEvent({
    request,
    action: "inventory.cabin_archived",
    actorUserId: request.auth?.userId,
    operatorId,
    metadata: { cabinId },
  });
}

export async function listAvailableCabins(scope: Scope, pagination: Pagination) {
  const base = listQuery(scope, {
    ...pagination,
    includeArchived: false,
    status: OperationalStatus.Active,
  });
  const activeLocations = await LocationModel.find({
    operatorId: oid(requireOperator(scope)),
    status: OperationalStatus.Active,
    archivedAt: { $exists: false },
  }).select("_id");
  const activeFloors = await FloorModel.find({
    operatorId: oid(requireOperator(scope)),
    status: OperationalStatus.Active,
    archivedAt: { $exists: false },
  }).select("_id");
  base.locationId = { $in: activeLocations.map((location) => location._id) };
  base.floorId = { $in: activeFloors.map((floor) => floor._id) };
  const items = await CabinModel.find(base).sort({ cabinNumber: 1 }).limit(pagination.limit).lean();
  return items.map(serialize);
}
