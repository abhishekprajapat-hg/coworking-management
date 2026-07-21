import crypto from "node:crypto";
import { Types } from "mongoose";
import {
  AllocationState,
  InventoryLockKind,
  OperationalStatus,
  QuotationItemType,
  QuotationState,
  RentalType,
  ReservationState,
} from "@the-office-on-rent/shared";
import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "../../http/api-error.js";
import { CabinModel, FloorModel, LocationModel, SeatModel } from "../inventory/inventory.models.js";
import { recordAuditEvent } from "../security/audit.service.js";
import { TenantCompanyModel } from "../tenants/tenant.models.js";
import {
  AllocationModel,
  InventoryLockModel,
  QuotationModel,
  QuotationVersionModel,
  ReservationModel,
  type CommercialResourceSnapshot,
} from "./commercial.models.js";
import type {
  allocationSchema,
  allocationTransitionSchema,
  availabilitySchema,
  quotationSchema,
  quotationTransitionSchema,
  reservationSchema,
  reservationTransitionSchema,
} from "./commercial.validation.js";

type Scope = NonNullable<Express.Request["scope"]>;
type AvailabilityInput = z.infer<typeof availabilitySchema>;
type QuotationInput = z.infer<typeof quotationSchema>;
type QuotationTransitionInput = z.infer<typeof quotationTransitionSchema>;
type ReservationInput = z.infer<typeof reservationSchema>;
type ReservationTransitionInput = z.infer<typeof reservationTransitionSchema>;
type AllocationInput = z.infer<typeof allocationSchema>;
type AllocationTransitionInput = z.infer<typeof allocationTransitionSchema>;

function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(id);
}

function operatorId(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return scope.operatorId;
}

function assertLocationAllowed(scope: Scope, locationId: string) {
  if (scope.locationIds.length > 0 && !scope.locationIds.includes(locationId)) {
    throw ApiError.forbidden("Location is outside authenticated scope");
  }
}

function assertTenantAllowed(scope: Scope, tenantCompanyId: string) {
  if (scope.tenantId && scope.tenantId !== tenantCompanyId) {
    throw ApiError.forbidden("Tenant company is outside authenticated scope");
  }
}

function serialize<T extends { _id: Types.ObjectId; [key: string]: unknown }>(document: T) {
  const { _id, __v: _version, ...rest } = document;
  return { ...rest, id: _id.toString() };
}

function normalizeDate(value: Date) {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function assertDateRange(startDate: Date, endDate: Date) {
  if (endDate <= startDate) throw ApiError.badRequest("End date must be after start date");
}

function enumerateLockDates(startDate: Date, endDate: Date) {
  assertDateRange(startDate, endDate);
  const dates: Date[] = [];
  const cursor = normalizeDate(startDate);
  const end = normalizeDate(endDate);
  while (cursor < end) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function isDuplicateKey(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

async function audit(request: Request, action: string, metadata: Record<string, unknown>) {
  await recordAuditEvent({
    request,
    action,
    actorUserId: request.auth?.userId,
    operatorId: request.scope?.operatorId,
    metadata,
  });
}

async function assertTenantExists(scope: Scope, tenantCompanyId: string) {
  assertTenantAllowed(scope, tenantCompanyId);
  const tenant = await TenantCompanyModel.findOne({
    _id: oid(tenantCompanyId),
    operatorId: oid(operatorId(scope)),
    archivedAt: { $exists: false },
  }).lean();
  if (!tenant) throw ApiError.notFound("Tenant company not found");
}

async function buildResourceSnapshot(
  scope: Scope,
  rentalType: RentalType,
  cabinId: string,
  seatIds: string[],
): Promise<CommercialResourceSnapshot> {
  const op = operatorId(scope);
  const cabin = await CabinModel.findOne({
    _id: oid(cabinId),
    operatorId: oid(op),
    archivedAt: { $exists: false },
  }).lean();
  if (!cabin) throw ApiError.notFound("Cabin not found");
  assertLocationAllowed(scope, cabin.locationId.toString());
  if (cabin.status !== OperationalStatus.Active) {
    throw ApiError.badRequest("Blocked, inactive and maintenance cabins cannot be reserved");
  }
  const [location, floor] = await Promise.all([
    LocationModel.findOne({
      _id: cabin.locationId,
      operatorId: oid(op),
      status: OperationalStatus.Active,
      archivedAt: { $exists: false },
    }).lean(),
    FloorModel.findOne({
      _id: cabin.floorId,
      operatorId: oid(op),
      status: OperationalStatus.Active,
      archivedAt: { $exists: false },
    }).lean(),
  ]);
  if (!location || !floor) {
    throw ApiError.badRequest("Inactive parent inventory cannot be reserved");
  }

  const allSeats = await SeatModel.find({
    operatorId: oid(op),
    cabinId: cabin._id,
    status: OperationalStatus.Active,
    archivedAt: { $exists: false },
  })
    .sort({ label: 1 })
    .lean();
  if (allSeats.length !== cabin.capacity) {
    throw ApiError.conflict("Cabin seat inventory is incomplete");
  }
  const selected =
    rentalType === RentalType.FullCabin
      ? allSeats
      : allSeats.filter((seat) => seatIds.includes(seat._id.toString()));
  if (rentalType !== RentalType.FullCabin && selected.length === 0) {
    throw ApiError.badRequest("Selected-seat and shared-cabin rentals require seat selection");
  }
  if (rentalType !== RentalType.FullCabin && selected.length !== new Set(seatIds).size) {
    throw ApiError.badRequest("One or more selected seats are not available in the cabin");
  }

  return {
    rentalType,
    locationId: cabin.locationId,
    floorId: cabin.floorId,
    cabinId: cabin._id,
    seatIds: selected.map((seat) => seat._id),
    cabinNumber: cabin.cabinNumber,
    cabinName: cabin.name,
    seatLabels: selected.map((seat) => seat.label),
    capacity: cabin.capacity,
    fullCabinMonthlyPricePaise: cabin.fullCabinMonthlyPricePaise,
    perSeatMonthlyPricePaise: cabin.perSeatMonthlyPricePaise,
  };
}

async function createLocks(
  scope: Scope,
  tenantCompanyId: string,
  ownerKind: InventoryLockKind,
  ownerId: Types.ObjectId,
  resource: CommercialResourceSnapshot,
  startDate: Date,
  endDate: Date,
) {
  const lockDates = enumerateLockDates(startDate, endDate);
  const locks = resource.seatIds.flatMap((seatId) =>
    lockDates.map((lockDate) => ({
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
      locationId: resource.locationId,
      floorId: resource.floorId,
      cabinId: resource.cabinId,
      seatId,
      ownerKind,
      ownerId,
      lockDate,
      startDate,
      endDate,
      active: true,
    })),
  );
  try {
    if (locks.length) await InventoryLockModel.insertMany(locks, { ordered: true });
  } catch (error) {
    await InventoryLockModel.updateMany(
      { ownerKind, ownerId, active: true },
      { $set: { active: false, releasedAt: new Date() } },
    );
    if (isDuplicateKey(error)) {
      throw ApiError.conflict("Requested cabin or seat is already reserved or allocated");
    }
    throw error;
  }
}

async function releaseLocks(ownerKind: InventoryLockKind, ownerId: Types.ObjectId) {
  await InventoryLockModel.updateMany(
    { ownerKind, ownerId, active: true },
    { $set: { active: false, releasedAt: new Date() } },
  );
}

async function expireReservations(scope: Scope) {
  const expired = await ReservationModel.find({
    operatorId: oid(operatorId(scope)),
    state: { $in: [ReservationState.Pending, ReservationState.Active] },
    expiresAt: { $lte: new Date() },
  });
  for (const reservation of expired) {
    reservation.state = ReservationState.Expired;
    await reservation.save();
    await releaseLocks(InventoryLockKind.Reservation, reservation._id);
  }
}

function totals(items: QuotationInput["items"]) {
  const calculated = items.map((item) => ({
    ...item,
    totalAmountPaise: item.quantity * item.unitAmountPaise,
  }));
  const nonSubtotalTypes: QuotationItemType[] = [
    QuotationItemType.Discount,
    QuotationItemType.Taxes,
    QuotationItemType.SecurityDeposit,
  ];
  const discountPaise = Math.abs(
    calculated
      .filter((item) => item.type === QuotationItemType.Discount)
      .reduce((sum, item) => sum + item.totalAmountPaise, 0),
  );
  const taxPaise = calculated
    .filter((item) => item.type === QuotationItemType.Taxes)
    .reduce((sum, item) => sum + item.totalAmountPaise, 0);
  const securityDepositPaise = calculated
    .filter((item) => item.type === QuotationItemType.SecurityDeposit)
    .reduce((sum, item) => sum + item.totalAmountPaise, 0);
  const subtotalPaise = calculated
    .filter((item) => !nonSubtotalTypes.includes(item.type))
    .reduce((sum, item) => sum + item.totalAmountPaise, 0);
  return {
    items: calculated,
    subtotalPaise,
    taxPaise,
    discountPaise,
    securityDepositPaise,
    totalPaise: subtotalPaise + taxPaise + securityDepositPaise - discountPaise,
  };
}

export async function searchAvailability(scope: Scope, input: AvailabilityInput) {
  await expireReservations(scope);
  assertDateRange(input.startDate, input.endDate);
  const op = operatorId(scope);
  const cabinQuery: Record<string, unknown> = {
    operatorId: oid(op),
    status: OperationalStatus.Active,
    archivedAt: { $exists: false },
  };
  if (input.locationId) {
    assertLocationAllowed(scope, input.locationId);
    cabinQuery.locationId = oid(input.locationId);
  } else if (scope.locationIds.length) {
    cabinQuery.locationId = { $in: scope.locationIds.map(oid) };
  }
  if (input.cabinId) cabinQuery._id = oid(input.cabinId);
  const cabins = await CabinModel.find(cabinQuery).sort({ cabinNumber: 1 }).lean();
  const lockDates = enumerateLockDates(input.startDate, input.endDate);
  const results = [];
  for (const cabin of cabins) {
    const seats = await SeatModel.find({
      operatorId: oid(op),
      cabinId: cabin._id,
      status: OperationalStatus.Active,
      archivedAt: { $exists: false },
    })
      .sort({ label: 1 })
      .lean();
    const locks = await InventoryLockModel.find({
      operatorId: oid(op),
      cabinId: cabin._id,
      lockDate: { $in: lockDates },
      active: true,
    }).lean();
    const lockedSeatIds = new Set(locks.map((lock) => lock.seatId.toString()));
    const availableSeats = seats.filter((seat) => !lockedSeatIds.has(seat._id.toString()));
    results.push({
      cabin: serialize(cabin),
      availableSeatCount: availableSeats.length,
      totalSeatCount: seats.length,
      canBookFullCabin: availableSeats.length === seats.length,
      seats: availableSeats.map(serialize),
      conflict:
        availableSeats.length === seats.length
          ? null
          : `${seats.length - availableSeats.length} seat(s) already reserved or allocated.`,
    });
  }
  return results.filter(
    (item) => !input.seatsRequired || item.availableSeatCount >= input.seatsRequired,
  );
}

export async function createQuotation(scope: Scope, input: QuotationInput, request: Request) {
  assertDateRange(input.startDate, input.endDate);
  await assertTenantExists(scope, input.tenantCompanyId);
  const resource = await buildResourceSnapshot(
    scope,
    input.rentalType,
    input.cabinId,
    input.seatIds,
  );
  const quote = await QuotationModel.create({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(input.tenantCompanyId),
    state: QuotationState.Draft,
    validUntil: input.validUntil,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
    updatedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  const computed = totals(input.items);
  const version = await QuotationVersionModel.create({
    operatorId: oid(operatorId(scope)),
    quotationId: quote._id,
    versionNumber: 1,
    stateSnapshot: quote.state,
    rentalType: input.rentalType,
    activationDate: input.activationDate,
    startDate: input.startDate,
    endDate: input.endDate,
    resourceSnapshot: resource,
    ...computed,
    currency: "INR",
    notes: input.notes,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  quote.currentVersionId = version._id;
  await quote.save();
  await audit(request, "commercial.quotation_created", {
    quotationId: quote._id.toString(),
    tenantCompanyId: input.tenantCompanyId,
  });
  return getQuotation(scope, quote._id.toString());
}

export async function listQuotations(scope: Scope) {
  const query: Record<string, unknown> = { operatorId: oid(operatorId(scope)) };
  if (scope.tenantId) query.tenantCompanyId = oid(scope.tenantId);
  const quotes = await QuotationModel.find(query).sort({ updatedAt: -1 }).lean();
  return quotes.map(serialize);
}

export async function getQuotation(scope: Scope, quotationId: string) {
  const quote = await QuotationModel.findOne({
    _id: oid(quotationId),
    operatorId: oid(operatorId(scope)),
  }).lean();
  if (!quote) throw ApiError.notFound("Quotation not found");
  assertTenantAllowed(scope, quote.tenantCompanyId.toString());
  const versions = await QuotationVersionModel.find({ quotationId: quote._id })
    .sort({ versionNumber: -1 })
    .lean();
  return { ...serialize(quote), versions: versions.map(serialize) };
}

export async function transitionQuotation(
  scope: Scope,
  quotationId: string,
  input: QuotationTransitionInput,
  request: Request,
) {
  const quote = await QuotationModel.findOne({
    _id: oid(quotationId),
    operatorId: oid(operatorId(scope)),
  });
  if (!quote) throw ApiError.notFound("Quotation not found");
  assertTenantAllowed(scope, quote.tenantCompanyId.toString());
  const allowed: Record<QuotationState, QuotationState[]> = {
    [QuotationState.Draft]: [QuotationState.Sent, QuotationState.Cancelled],
    [QuotationState.Sent]: [
      QuotationState.Accepted,
      QuotationState.Rejected,
      QuotationState.Expired,
      QuotationState.Cancelled,
    ],
    [QuotationState.Accepted]: [QuotationState.Cancelled],
    [QuotationState.Rejected]: [],
    [QuotationState.Expired]: [],
    [QuotationState.Cancelled]: [],
  };
  if (!allowed[quote.state].includes(input.state)) {
    throw ApiError.badRequest(`Cannot move quotation from ${quote.state} to ${input.state}`);
  }
  quote.state = input.state;
  quote.updatedByUserId = request.auth?.userId ? oid(request.auth.userId) : undefined;
  if (input.state === QuotationState.Accepted) quote.acceptedAt = new Date();
  if (input.state === QuotationState.Rejected) quote.rejectedAt = new Date();
  if (input.state === QuotationState.Cancelled) quote.cancelledAt = new Date();
  await quote.save();
  await audit(request, `commercial.quotation_${input.state.toLowerCase()}`, {
    quotationId,
  });
  return getQuotation(scope, quotationId);
}

async function quoteCommercialSnapshot(scope: Scope, quotationId?: string) {
  if (!quotationId) return undefined;
  const quote = await QuotationModel.findOne({
    _id: oid(quotationId),
    operatorId: oid(operatorId(scope)),
    state: QuotationState.Accepted,
  }).lean();
  if (!quote?.currentVersionId)
    throw ApiError.badRequest("Reservation requires an accepted quotation");
  const version = await QuotationVersionModel.findById(quote.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Quotation version not found");
  return { quote, version };
}

export async function createReservation(scope: Scope, input: ReservationInput, request: Request) {
  await expireReservations(scope);
  assertDateRange(input.startDate, input.endDate);
  if (input.expiresAt <= new Date())
    throw ApiError.badRequest("Reservation expiry must be in the future");
  await assertTenantExists(scope, input.tenantCompanyId);
  const quote = await quoteCommercialSnapshot(scope, input.quotationId);
  const resource = quote
    ? quote.version.resourceSnapshot
    : await buildResourceSnapshot(scope, input.rentalType, input.cabinId, input.seatIds);
  const reservation = await ReservationModel.create({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(input.tenantCompanyId),
    quotationId: quote?.quote._id,
    quotationVersionId: quote?.version._id,
    state: ReservationState.Active,
    rentalType: resource.rentalType,
    startDate: input.startDate,
    endDate: input.endDate,
    expiresAt: input.expiresAt,
    resourceSnapshot: resource,
    commercialSnapshot: { currency: "INR", amountPaise: quote?.version.totalPaise ?? 0 },
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  try {
    await createLocks(
      scope,
      input.tenantCompanyId,
      InventoryLockKind.Reservation,
      reservation._id,
      resource,
      input.startDate,
      input.endDate,
    );
  } catch (error) {
    reservation.state = ReservationState.Cancelled;
    reservation.cancelledAt = new Date();
    await reservation.save();
    throw error;
  }
  await audit(request, "commercial.reservation_created", {
    reservationId: reservation._id.toString(),
    tenantCompanyId: input.tenantCompanyId,
  });
  return serialize(reservation.toObject());
}

export async function listReservations(scope: Scope) {
  await expireReservations(scope);
  const query: Record<string, unknown> = { operatorId: oid(operatorId(scope)) };
  if (scope.tenantId) query.tenantCompanyId = oid(scope.tenantId);
  const reservations = await ReservationModel.find(query).sort({ updatedAt: -1 }).lean();
  return reservations.map(serialize);
}

export async function transitionReservation(
  scope: Scope,
  reservationId: string,
  input: ReservationTransitionInput,
  request: Request,
) {
  const reservation = await ReservationModel.findOne({
    _id: oid(reservationId),
    operatorId: oid(operatorId(scope)),
  });
  if (!reservation) throw ApiError.notFound("Reservation not found");
  assertTenantAllowed(scope, reservation.tenantCompanyId.toString());
  const allowed: Record<ReservationState, ReservationState[]> = {
    [ReservationState.Pending]: [
      ReservationState.Active,
      ReservationState.Cancelled,
      ReservationState.Expired,
    ],
    [ReservationState.Active]: [
      ReservationState.Cancelled,
      ReservationState.Expired,
      ReservationState.Converted,
    ],
    [ReservationState.Expired]: [],
    [ReservationState.Converted]: [],
    [ReservationState.Cancelled]: [],
  };
  if (!allowed[reservation.state].includes(input.state)) {
    throw ApiError.badRequest(
      `Cannot move reservation from ${reservation.state} to ${input.state}`,
    );
  }
  reservation.state = input.state;
  const reservationReleaseStates: ReservationState[] = [
    ReservationState.Cancelled,
    ReservationState.Expired,
  ];
  if (reservationReleaseStates.includes(input.state)) {
    reservation.cancelledAt = input.state === ReservationState.Cancelled ? new Date() : undefined;
    await releaseLocks(InventoryLockKind.Reservation, reservation._id);
  }
  await reservation.save();
  await audit(request, `commercial.reservation_${input.state.toLowerCase()}`, { reservationId });
  return serialize(reservation.toObject());
}

export async function convertReservation(scope: Scope, reservationId: string, request: Request) {
  await expireReservations(scope);
  const reservation = await ReservationModel.findOne({
    _id: oid(reservationId),
    operatorId: oid(operatorId(scope)),
  });
  if (!reservation) throw ApiError.notFound("Reservation not found");
  assertTenantAllowed(scope, reservation.tenantCompanyId.toString());
  if (reservation.allocationId) {
    const existing = await AllocationModel.findById(reservation.allocationId).lean();
    if (existing) return serialize(existing);
  }
  const convertibleReservationStates: ReservationState[] = [
    ReservationState.Active,
    ReservationState.Pending,
  ];
  if (!convertibleReservationStates.includes(reservation.state)) {
    throw ApiError.badRequest(`Cannot convert reservation in ${reservation.state} state`);
  }
  if (reservation.expiresAt <= new Date()) {
    reservation.state = ReservationState.Expired;
    await reservation.save();
    await releaseLocks(InventoryLockKind.Reservation, reservation._id);
    throw ApiError.badRequest("Expired reservations cannot be converted");
  }
  const allocation = await AllocationModel.create({
    operatorId: reservation.operatorId,
    tenantCompanyId: reservation.tenantCompanyId,
    reservationId: reservation._id,
    quotationId: reservation.quotationId,
    quotationVersionId: reservation.quotationVersionId,
    state: reservation.startDate > new Date() ? AllocationState.Scheduled : AllocationState.Active,
    rentalType: reservation.rentalType,
    activationDate: reservation.startDate,
    startDate: reservation.startDate,
    endDate: reservation.endDate,
    resourceSnapshot: reservation.resourceSnapshot,
    commercialSnapshot: reservation.commercialSnapshot,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  await InventoryLockModel.updateMany(
    { ownerKind: InventoryLockKind.Reservation, ownerId: reservation._id, active: true },
    { $set: { ownerKind: InventoryLockKind.Allocation, ownerId: allocation._id } },
  );
  reservation.state = ReservationState.Converted;
  reservation.convertedAt = new Date();
  reservation.allocationId = allocation._id;
  await reservation.save();
  await audit(request, "commercial.reservation_converted", {
    reservationId,
    allocationId: allocation._id.toString(),
  });
  return serialize(allocation.toObject());
}

export async function createAllocation(scope: Scope, input: AllocationInput, request: Request) {
  await expireReservations(scope);
  assertDateRange(input.startDate, input.endDate);
  await assertTenantExists(scope, input.tenantCompanyId);
  const resource = await buildResourceSnapshot(
    scope,
    input.rentalType,
    input.cabinId,
    input.seatIds,
  );
  const allocation = await AllocationModel.create({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(input.tenantCompanyId),
    quotationId: input.quotationId ? oid(input.quotationId) : undefined,
    quotationVersionId: input.quotationVersionId ? oid(input.quotationVersionId) : undefined,
    state: input.activationDate > new Date() ? AllocationState.Scheduled : AllocationState.Active,
    rentalType: input.rentalType,
    activationDate: input.activationDate,
    startDate: input.startDate,
    endDate: input.endDate,
    resourceSnapshot: resource,
    commercialSnapshot: { currency: "INR", amountPaise: input.amountPaise },
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  try {
    await createLocks(
      scope,
      input.tenantCompanyId,
      InventoryLockKind.Allocation,
      allocation._id,
      resource,
      input.startDate,
      input.endDate,
    );
  } catch (error) {
    allocation.state = AllocationState.Cancelled;
    allocation.cancelledAt = new Date();
    await allocation.save();
    throw error;
  }
  await audit(request, "commercial.allocation_created", {
    allocationId: allocation._id.toString(),
    tenantCompanyId: input.tenantCompanyId,
  });
  return serialize(allocation.toObject());
}

export async function listAllocations(scope: Scope) {
  const query: Record<string, unknown> = { operatorId: oid(operatorId(scope)) };
  if (scope.tenantId) query.tenantCompanyId = oid(scope.tenantId);
  const allocations = await AllocationModel.find(query).sort({ startDate: -1 }).lean();
  return allocations.map(serialize);
}

export async function transitionAllocation(
  scope: Scope,
  allocationId: string,
  input: AllocationTransitionInput,
  request: Request,
) {
  const allocation = await AllocationModel.findOne({
    _id: oid(allocationId),
    operatorId: oid(operatorId(scope)),
  });
  if (!allocation) throw ApiError.notFound("Allocation not found");
  assertTenantAllowed(scope, allocation.tenantCompanyId.toString());
  const allowed: Record<AllocationState, AllocationState[]> = {
    [AllocationState.Scheduled]: [AllocationState.Active, AllocationState.Cancelled],
    [AllocationState.Active]: [AllocationState.Ended, AllocationState.Cancelled],
    [AllocationState.Ended]: [],
    [AllocationState.Cancelled]: [],
  };
  if (!allowed[allocation.state].includes(input.state)) {
    throw ApiError.badRequest(`Cannot move allocation from ${allocation.state} to ${input.state}`);
  }
  allocation.state = input.state;
  const allocationReleaseStates: AllocationState[] = [
    AllocationState.Ended,
    AllocationState.Cancelled,
  ];
  if (allocationReleaseStates.includes(input.state)) {
    allocation.endedAt = input.state === AllocationState.Ended ? new Date() : undefined;
    allocation.cancelledAt = input.state === AllocationState.Cancelled ? new Date() : undefined;
    await releaseLocks(InventoryLockKind.Allocation, allocation._id);
  }
  await allocation.save();
  await audit(request, `commercial.allocation_${input.state.toLowerCase()}`, { allocationId });
  return serialize(allocation.toObject());
}

function pdfEscape(text: string) {
  return text.replace(/[()\\]/g, "\\$&");
}

export async function generateQuotationPdf(scope: Scope, quotationId: string) {
  const quote = await getQuotation(scope, quotationId);
  const latest = quote.versions[0] as Record<string, unknown> | undefined;
  if (!latest) throw ApiError.notFound("Quotation version not found");
  const lines = [
    "The Office on Rent - Quotation",
    `Quotation: ${quotationId}`,
    `State: ${quote.state as string}`,
    `Rental: ${latest["rentalType"] as string}`,
    `Total paise: ${latest["totalPaise"] as number}`,
    `Generated: ${new Date().toISOString()}`,
  ];
  const content = lines
    .map((line, index) => `BT /F1 12 Tf 72 ${740 - index * 22} Td (${pdfEscape(line)}) Tj ET`)
    .join("\n");
  const id = crypto.randomBytes(8).toString("hex");
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length ${content.length} >> stream
${content}
endstream endobj
6 0 obj << /Producer (The Office on Rent ${id}) >> endobj
trailer << /Root 1 0 R >>
%%EOF`;
  return Buffer.from(pdf, "utf8");
}
