import { Types } from "mongoose";
import {
  AgreementState,
  AllocationState,
  KycState,
  MeetingBookingStatus,
  OperationalStatus,
  SecurityDepositTransactionType,
} from "@the-office-on-rent/shared";
import { ApiError } from "../../http/api-error.js";
import { AgreementModel } from "../agreements/agreement.models.js";
import {
  BillingEventModel,
  InvoiceModel,
  PaymentModel,
  SecurityDepositTransactionModel,
} from "../billing/billing.models.js";
import { AllocationModel } from "../commercial/commercial.models.js";
import { CabinModel, LocationModel, SeatModel } from "../inventory/inventory.models.js";
import { KycSubmissionModel } from "../kyc/kyc.models.js";
import {
  MeetingRoomBookingModel,
  MeetingRoomModel,
  SupportTicketModel,
} from "../operations/operations.models.js";
import { AuditEventModel } from "../security/security.models.js";
import { TenantCompanyModel } from "../tenants/tenant.models.js";
import type { auditQuerySchema, reportQuerySchema } from "./governance.validation.js";
import type { z } from "zod";

type Scope = { operatorId?: string; locationIds: string[]; tenantId?: string };
type ReportQuery = z.infer<typeof reportQuerySchema>;
type AuditQuery = z.infer<typeof auditQuerySchema>;

function oid(value?: string) {
  if (!value) return undefined;
  if (!Types.ObjectId.isValid(value)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(value);
}

function operatorOid(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return oid(scope.operatorId)!;
}

function scopedLocationFilter(scope: Scope, requestedLocationId?: string) {
  if (requestedLocationId) {
    if (scope.locationIds.length > 0 && !scope.locationIds.includes(requestedLocationId)) {
      throw ApiError.forbidden("Location is outside the authenticated user scope");
    }
    return oid(requestedLocationId);
  }
  return scope.locationIds.length > 0 ? { $in: scope.locationIds.map((id) => oid(id)) } : undefined;
}

function dateFilter(query: Pick<ReportQuery, "from" | "to">) {
  const filter: Record<string, Date> = {};
  if (query.from) filter.$gte = query.from;
  if (query.to) filter.$lte = query.to;
  return Object.keys(filter).length ? filter : undefined;
}

function paginateRows(rows: Array<Record<string, unknown>>, query: ReportQuery | AuditQuery) {
  const direction = "direction" in query && query.direction === "desc" ? -1 : 1;
  const sortKey = "sort" in query ? query.sort : "createdAt";
  const sorted = [...rows].sort((left, right) => {
    const a = left[sortKey];
    const b = right[sortKey];
    return String(a ?? "").localeCompare(String(b ?? "")) * direction;
  });
  const total = sorted.length;
  const start = (query.page - 1) * query.limit;
  return {
    rows: sorted.slice(start, start + query.limit),
    page: query.page,
    limit: query.limit,
    total,
  };
}

function serialize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Types.ObjectId) return value.toString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key === "_id" ? "id" : key, serialize(entry)]),
    );
  }
  return value;
}

function paise(value: number) {
  return Number.isFinite(value) ? value : 0;
}

async function allocationSeatIds(scope: Scope, query: ReportQuery) {
  const filter: Record<string, unknown> = {
    operatorId: operatorOid(scope),
    state: { $in: [AllocationState.Active, AllocationState.Scheduled] },
  };
  const allocations = await AllocationModel.find(filter).lean();
  return new Set(
    allocations
      .filter((allocation) => {
        const locationId = allocation.resourceSnapshot.locationId.toString();
        return !query.locationId || locationId === query.locationId;
      })
      .flatMap((allocation) =>
        allocation.resourceSnapshot.seatIds.map((seatId) => seatId.toString()),
      ),
  );
}

async function inventoryReport(scope: Scope, query: ReportQuery) {
  const locationFilter = scopedLocationFilter(scope, query.locationId);
  const locationQuery: Record<string, unknown> = {
    operatorId: operatorOid(scope),
    archivedAt: { $exists: false },
  };
  if (locationFilter) locationQuery._id = locationFilter;
  const [locations, cabins, seats, allocatedSeatIds] = await Promise.all([
    LocationModel.find(locationQuery).lean(),
    CabinModel.find({
      operatorId: operatorOid(scope),
      ...(locationFilter ? { locationId: locationFilter } : {}),
      archivedAt: { $exists: false },
    }).lean(),
    SeatModel.find({
      operatorId: operatorOid(scope),
      ...(locationFilter ? { locationId: locationFilter } : {}),
      archivedAt: { $exists: false },
    }).lean(),
    allocationSeatIds(scope, query),
  ]);
  const cabinById = new Map(cabins.map((cabin) => [cabin._id.toString(), cabin]));
  if (query.report === "location-occupancy") {
    const rows = locations.map((location) => {
      const locationSeats = seats.filter(
        (seat) => seat.locationId.toString() === location._id.toString(),
      );
      const occupied = locationSeats.filter((seat) =>
        allocatedSeatIds.has(seat._id.toString()),
      ).length;
      return {
        locationId: location._id.toString(),
        name: location.name,
        totalSeats: locationSeats.length,
        occupiedSeats: occupied,
        availableSeats: locationSeats.length - occupied,
        occupancyPercent: locationSeats.length
          ? Math.round((occupied / locationSeats.length) * 100)
          : 0,
      };
    });
    return paginateRows(rows, query);
  }
  if (query.report === "cabin-occupancy" || query.report === "available-inventory") {
    const rows = cabins.map((cabin) => {
      const cabinSeats = seats.filter((seat) => seat.cabinId.toString() === cabin._id.toString());
      const occupied = cabinSeats.filter((seat) =>
        allocatedSeatIds.has(seat._id.toString()),
      ).length;
      return {
        cabinId: cabin._id.toString(),
        name: cabin.name,
        cabinNumber: cabin.cabinNumber,
        locationId: cabin.locationId.toString(),
        status: cabin.status,
        totalSeats: cabinSeats.length,
        occupiedSeats: occupied,
        availableSeats:
          cabin.status === OperationalStatus.Active ? Math.max(0, cabinSeats.length - occupied) : 0,
      };
    });
    return paginateRows(rows, query);
  }
  const rows = seats.map((seat) => ({
    seatId: seat._id.toString(),
    label: seat.label,
    cabinId: seat.cabinId.toString(),
    cabinNumber: cabinById.get(seat.cabinId.toString())?.cabinNumber,
    locationId: seat.locationId.toString(),
    status: allocatedSeatIds.has(seat._id.toString()) ? "OCCUPIED" : seat.status,
  }));
  return paginateRows(rows, query);
}

async function financialReport(scope: Scope, query: ReportQuery) {
  const tenantFilter = scope.tenantId ?? query.tenantCompanyId;
  const invoiceFilter: Record<string, unknown> = { operatorId: operatorOid(scope) };
  if (tenantFilter) invoiceFilter.tenantCompanyId = oid(tenantFilter);
  const dueDate = dateFilter(query);
  if (dueDate) invoiceFilter.dueDate = dueDate;
  const [invoices, payments, deposits, tenants] = await Promise.all([
    InvoiceModel.find(invoiceFilter).lean(),
    PaymentModel.find({
      operatorId: operatorOid(scope),
      ...(tenantFilter ? { tenantCompanyId: oid(tenantFilter) } : {}),
      ...(dateFilter(query) ? { receivedAt: dateFilter(query) } : {}),
    }).lean(),
    SecurityDepositTransactionModel.find({
      operatorId: operatorOid(scope),
      ...(tenantFilter ? { tenantCompanyId: oid(tenantFilter) } : {}),
    }).lean(),
    TenantCompanyModel.find({ operatorId: operatorOid(scope) }).lean(),
  ]);
  const tenantNames = new Map(tenants.map((tenant) => [tenant._id.toString(), tenant.displayName]));
  if (query.report === "monthly-revenue") {
    const map = new Map<string, number>();
    for (const payment of payments) {
      const key = payment.receivedAt.toISOString().slice(0, 7);
      map.set(key, (map.get(key) ?? 0) + payment.amountPaise);
    }
    return paginateRows(
      [...map.entries()].map(([month, revenuePaise]) => ({ month, revenuePaise })),
      query,
    );
  }
  if (query.report === "invoice-collection") {
    const rows = invoices.map((invoice) => ({
      invoiceId: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      tenantCompanyId: invoice.tenantCompanyId.toString(),
      tenantName: tenantNames.get(invoice.tenantCompanyId.toString()),
      totalPaise: invoice.totalPaise,
      paidPaise: invoice.paidPaise,
      amountDuePaise: invoice.amountDuePaise,
      state: invoice.state,
    }));
    return paginateRows(rows, query);
  }
  if (query.report === "aging-buckets") {
    const now = new Date();
    const buckets = { current: 0, days1To30: 0, days31To60: 0, days61To90: 0, days90Plus: 0 };
    for (const invoice of invoices) {
      const days = Math.floor((now.getTime() - invoice.dueDate.getTime()) / 86_400_000);
      if (days <= 0) buckets.current += invoice.amountDuePaise;
      else if (days <= 30) buckets.days1To30 += invoice.amountDuePaise;
      else if (days <= 60) buckets.days31To60 += invoice.amountDuePaise;
      else if (days <= 90) buckets.days61To90 += invoice.amountDuePaise;
      else buckets.days90Plus += invoice.amountDuePaise;
    }
    return paginateRows([buckets], query);
  }
  if (query.report === "security-deposits") {
    const byTenant = new Map<string, number>();
    for (const entry of deposits) {
      const tenant = entry.tenantCompanyId.toString();
      const sign =
        entry.type === SecurityDepositTransactionType.Received ||
        entry.type === SecurityDepositTransactionType.Requested
          ? 1
          : -1;
      byTenant.set(tenant, (byTenant.get(tenant) ?? 0) + sign * entry.amountPaise);
    }
    return paginateRows(
      [...byTenant.entries()].map(([tenantCompanyId, balancePaise]) => ({
        tenantCompanyId,
        tenantName: tenantNames.get(tenantCompanyId),
        balancePaise,
      })),
      query,
    );
  }
  if (query.report === "tenant-ledger") {
    const billingEvents = await BillingEventModel.find({
      operatorId: operatorOid(scope),
      ...(tenantFilter ? { tenantCompanyId: oid(tenantFilter) } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();
    return paginateRows(serialize(billingEvents) as Array<Record<string, unknown>>, query);
  }
  const rows = invoices
    .filter((invoice) => invoice.amountDuePaise > 0)
    .map((invoice) => ({
      invoiceId: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      tenantCompanyId: invoice.tenantCompanyId.toString(),
      tenantName: tenantNames.get(invoice.tenantCompanyId.toString()),
      amountDuePaise: paise(invoice.amountDuePaise),
      dueDate: invoice.dueDate.toISOString(),
      state: invoice.state,
    }));
  return paginateRows(rows, query);
}

async function workflowReport(scope: Scope, query: ReportQuery) {
  const locationFilter = scopedLocationFilter(scope, query.locationId);
  if (query.report === "agreements-expiring" || query.report === "move-ins-move-outs") {
    const agreements = await AgreementModel.find({
      operatorId: operatorOid(scope),
      ...(locationFilter ? { locationId: locationFilter } : {}),
      ...(query.report === "agreements-expiring"
        ? {
            state: { $in: [AgreementState.Active, AgreementState.Expiring] },
            endDate: dateFilter(query) ?? { $exists: true },
          }
        : {
            $or: [
              { startDate: dateFilter(query) ?? { $exists: true } },
              { terminatedAt: dateFilter(query) ?? { $exists: true } },
            ],
          }),
    }).lean();
    return paginateRows(serialize(agreements) as Array<Record<string, unknown>>, query);
  }
  if (query.report === "pending-kyc") {
    const submissions = await KycSubmissionModel.find({
      operatorId: operatorOid(scope),
      state: { $nin: [KycState.Approved] },
    }).lean();
    return paginateRows(serialize(submissions) as Array<Record<string, unknown>>, query);
  }
  if (query.report === "ticket-sla-performance") {
    const tickets = await SupportTicketModel.find({
      operatorId: operatorOid(scope),
      ...(locationFilter ? { locationId: locationFilter } : {}),
    }).lean();
    const rows = tickets.map((ticket) => ({
      ticketId: ticket._id.toString(),
      title: ticket.title,
      status: ticket.status,
      priority: ticket.priority,
      slaDueAt: ticket.slaDueAt?.toISOString(),
      resolvedAt: ticket.resolvedAt?.toISOString(),
      breached: Boolean(ticket.slaDueAt && (ticket.resolvedAt ?? new Date()) > ticket.slaDueAt),
    }));
    return paginateRows(rows, query);
  }
  const rooms = await MeetingRoomModel.find({
    operatorId: operatorOid(scope),
    ...(locationFilter ? { locationId: locationFilter } : {}),
  }).lean();
  const bookings = await MeetingRoomBookingModel.find({
    operatorId: operatorOid(scope),
    meetingRoomId: { $in: rooms.map((room) => room._id) },
    status: { $in: [MeetingBookingStatus.Approved, MeetingBookingStatus.Requested] },
    ...(dateFilter(query) ? { startAt: dateFilter(query) } : {}),
  }).lean();
  const rows = rooms.map((room) => {
    const roomBookings = bookings.filter(
      (booking) => booking.meetingRoomId.toString() === room._id.toString(),
    );
    const minutes = roomBookings.reduce(
      (sum, booking) =>
        sum + Math.max(0, booking.endAt.getTime() - booking.startAt.getTime()) / 60_000,
      0,
    );
    return {
      meetingRoomId: room._id.toString(),
      name: room.name,
      bookingCount: roomBookings.length,
      utilizedMinutes: Math.round(minutes),
      revenuePaise: roomBookings.reduce((sum, booking) => sum + booking.chargePaise, 0),
    };
  });
  return paginateRows(rows, query);
}

export async function runReport(scope: Scope, query: ReportQuery) {
  if (
    ["location-occupancy", "cabin-occupancy", "seat-occupancy", "available-inventory"].includes(
      query.report,
    )
  ) {
    return { report: query.report, ...(await inventoryReport(scope, query)) };
  }
  if (
    [
      "monthly-revenue",
      "invoice-collection",
      "outstanding-balances",
      "aging-buckets",
      "tenant-ledger",
      "security-deposits",
    ].includes(query.report)
  ) {
    return { report: query.report, ...(await financialReport(scope, query)) };
  }
  return { report: query.report, ...(await workflowReport(scope, query)) };
}

export function toCsv(rows: Array<Record<string, unknown>>) {
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
  ].join("\n");
}

export async function listAuditEvents(scope: Scope, query: AuditQuery) {
  const filter: Record<string, unknown> = { operatorId: operatorOid(scope) };
  if (query.action) filter.action = query.action;
  if (query.resourceType) filter.resourceType = query.resourceType;
  if (query.resourceId) filter.resourceId = query.resourceId;
  if (query.requestId) filter.requestId = query.requestId;
  const createdAt = dateFilter(query);
  if (createdAt) filter.createdAt = createdAt;
  if (scope.locationIds.length > 0) {
    filter.$or = [
      { locationId: { $in: scope.locationIds.map((id) => oid(id)) } },
      { locationId: { $exists: false } },
    ];
  }
  const total = await AuditEventModel.countDocuments(filter);
  const events = await AuditEventModel.find(filter)
    .sort({ createdAt: -1 })
    .skip((query.page - 1) * query.limit)
    .limit(query.limit)
    .lean();
  return {
    rows: serialize(events) as Array<Record<string, unknown>>,
    page: query.page,
    limit: query.limit,
    total,
  };
}
