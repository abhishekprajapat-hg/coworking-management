import type { Request } from "express";
import { Types } from "mongoose";
import {
  AllocationState,
  TenantCompanyStatus,
  TenantMemberAccessStatus,
} from "@the-office-on-rent/shared";
import { ApiError } from "../../http/api-error.js";
import { recordAuditEvent } from "../security/audit.service.js";
import { AgreementModel, AgreementVersionModel } from "../agreements/agreement.models.js";
import { AllocationModel } from "../commercial/commercial.models.js";
import { LocationModel } from "../inventory/inventory.models.js";
import { KycSubmissionModel, DocumentModel } from "../kyc/kyc.models.js";
import {
  InvoiceModel,
  PaymentModel,
  SecurityDepositTransactionModel,
} from "../billing/billing.models.js";
import {
  TenantActivityModel,
  TenantCompanyModel,
  TenantMemberModel,
} from "../tenants/tenant.models.js";
import {
  TenantNotificationPreferenceModel,
  TenantPortalRequestModel,
  TenantSeatAssignmentModel,
} from "./portal.models.js";
import type {
  additionalSpaceRequestSchema,
  moveOutRequestSchema,
  notificationPreferenceSchema,
  paymentReferenceSchema,
  portalCompanyUpdateSchema,
  portalMemberSchema,
  portalMemberUpdateSchema,
  seatAssignmentSchema,
} from "./portal.validation.js";
import type { z } from "zod";

type Scope = NonNullable<Request["scope"]>;
type CompanyUpdate = z.infer<typeof portalCompanyUpdateSchema>;
type MemberInput = z.infer<typeof portalMemberSchema>;
type MemberUpdate = z.infer<typeof portalMemberUpdateSchema>;
type SeatAssignmentInput = z.infer<typeof seatAssignmentSchema>;
type PaymentReferenceInput = z.infer<typeof paymentReferenceSchema>;
type AdditionalSpaceRequest = z.infer<typeof additionalSpaceRequestSchema>;
type MoveOutRequest = z.infer<typeof moveOutRequestSchema>;
type NotificationPreferences = z.infer<typeof notificationPreferenceSchema>;

function oid(id: string | Types.ObjectId) {
  if (typeof id !== "string") return id;
  if (!Types.ObjectId.isValid(id)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(id);
}

function operatorOid(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return oid(scope.operatorId);
}

function tenantId(scope: Scope) {
  if (!scope.tenantId) throw ApiError.forbidden("Tenant company scope is required");
  return scope.tenantId;
}

function actor(request: Request) {
  return request.auth?.userId ? oid(request.auth.userId) : undefined;
}

function serialize(document: unknown): unknown {
  if (document instanceof Date) return document.toISOString();
  if (document instanceof Types.ObjectId) return document.toString();
  if (Array.isArray(document)) return document.map(serialize);
  if (document && typeof document === "object") {
    return Object.fromEntries(
      Object.entries(document).map(([key, value]) => [
        key === "_id" ? "id" : key,
        serialize(value),
      ]),
    );
  }
  return document;
}

function mask(value?: string) {
  if (!value) return undefined;
  if (value.length <= 4) return "*".repeat(value.length);
  return `${value.slice(0, 2)}${"*".repeat(Math.max(2, value.length - 4))}${value.slice(-2)}`;
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function normalizePhone(value: string) {
  return value.replace(/\D/g, "");
}

async function audit(
  scope: Scope,
  request: Request,
  action: string,
  metadata: Record<string, unknown>,
) {
  await recordAuditEvent({
    request,
    action,
    actorUserId: request.auth?.userId,
    operatorId: scope.operatorId,
    metadata: { tenantCompanyId: tenantId(scope), ...metadata },
  });
  await TenantActivityModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    actorUserId: actor(request),
    action,
    message: action.replaceAll(".", " "),
    metadata,
  });
}

async function getTenant(scope: Scope) {
  const tenant = await TenantCompanyModel.findOne({
    _id: oid(tenantId(scope)),
    operatorId: operatorOid(scope),
    archivedAt: { $exists: false },
  }).lean();
  if (!tenant) throw ApiError.notFound("Tenant company not found");
  return tenant;
}

function serializeCompany(company: Record<string, unknown>) {
  const { pan, gstin, cin, _id, __v: _version, ...rest } = company;
  return {
    ...(serialize(rest) as Record<string, unknown>),
    id: (_id as Types.ObjectId).toString(),
    panMasked: mask(pan as string | undefined),
    gstinMasked: mask(gstin as string | undefined),
    cinMasked: mask(cin as string | undefined),
  };
}

async function activeAgreement(scope: Scope) {
  const agreement = await AgreementModel.findOne({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    state: { $in: ["ACTIVE", "EXPIRING"] },
  })
    .sort({ startDate: -1 })
    .lean();
  if (!agreement) return null;
  const [version, allocation, location] = await Promise.all([
    AgreementVersionModel.findById(agreement.currentVersionId).lean(),
    agreement.allocationId
      ? AllocationModel.findOne({
          _id: agreement.allocationId,
          operatorId: operatorOid(scope),
          tenantCompanyId: oid(tenantId(scope)),
          state: { $in: [AllocationState.Active, AllocationState.Scheduled] },
        }).lean()
      : null,
    LocationModel.findById(agreement.locationId).lean(),
  ]);
  return { agreement, version, allocation, location };
}

function depositBalance(entries: Array<{ type: string; amountPaise: number }>) {
  return entries.reduce((sum, entry) => {
    if (entry.type === "RECEIVED") return sum + entry.amountPaise;
    if (entry.type === "DEDUCTED" || entry.type === "REFUNDED") return sum - entry.amountPaise;
    return sum;
  }, 0);
}

export async function getTenantPortalDashboard(scope: Scope) {
  const tenant = await getTenant(scope);
  const agreementBundle = await activeAgreement(scope);
  const agreement = agreementBundle?.agreement;
  const [members, assignments, invoices, payments, deposits, kyc, documents, requests] =
    await Promise.all([
      TenantMemberModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
        archivedAt: { $exists: false },
      })
        .sort({ fullName: 1 })
        .lean(),
      TenantSeatAssignmentModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
        unassignedAt: { $exists: false },
      }).lean(),
      InvoiceModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
      })
        .sort({ dueDate: 1 })
        .lean(),
      PaymentModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
      })
        .sort({ receivedAt: -1 })
        .limit(5)
        .lean(),
      SecurityDepositTransactionModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
      })
        .sort({ createdAt: 1 })
        .lean(),
      KycSubmissionModel.findOne({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
      }).lean(),
      DocumentModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
        archivedAt: { $exists: false },
      }).lean(),
      TenantPortalRequestModel.find({
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);
  const latestInvoice = invoices.at(-1);
  const outstandingBalancePaise = invoices.reduce(
    (sum, invoice) => sum + invoice.amountDuePaise,
    0,
  );
  const nextDueInvoice = invoices.find((invoice) => invoice.amountDuePaise > 0);
  const currentRentPaise = agreementBundle?.version?.commercialSnapshot.agreedRentPaise ?? 0;
  return {
    company: serializeCompany(tenant),
    location: agreementBundle?.location ? serialize(agreementBundle.location) : null,
    space: agreementBundle
      ? {
          agreement: serialize(agreementBundle.agreement),
          allocation: serialize(agreementBundle.allocation),
          resourceSnapshot: serialize(agreementBundle.version?.resourceSnapshot),
          currentRentPaise,
          agreementExpiry: agreement?.endDate,
        }
      : null,
    members: serialize(members),
    seatAssignments: serialize(assignments),
    billing: {
      outstandingBalancePaise,
      nextDueDate: nextDueInvoice?.dueDate,
      latestInvoice: latestInvoice ? serialize(latestInvoice) : null,
      recentPayments: serialize(payments),
    },
    securityDeposit: {
      balancePaise: depositBalance(deposits),
      transactions: serialize(deposits),
    },
    kyc: {
      state: kyc?.state ?? "NOT_STARTED",
      progressPercent: kyc?.progressPercent ?? 0,
      documentsUploaded: documents.length,
    },
    supportSummary: {
      openRequests: requests.filter((request) => request.status === "SUBMITTED").length,
      latestRequests: serialize(requests),
    },
    announcements: [],
    quickActions: [
      "UPLOAD_KYC",
      "DOWNLOAD_INVOICE",
      "SUBMIT_PAYMENT_REFERENCE",
      "REQUEST_SPACE",
      "REQUEST_MOVE_OUT",
    ],
  };
}

export async function updateTenantPortalCompany(
  scope: Scope,
  input: CompanyUpdate,
  request: Request,
) {
  await getTenant(scope);
  const update: Record<string, unknown> = { ...input, updatedByUserId: actor(request) };
  await TenantCompanyModel.updateOne(
    { _id: oid(tenantId(scope)), operatorId: operatorOid(scope) },
    { $set: update },
  );
  await audit(scope, request, "tenant_portal.company_updated", {
    fields: Object.keys(input),
  });
  return getTenantPortalDashboard(scope);
}

export async function createPortalMember(scope: Scope, input: MemberInput, request: Request) {
  await getTenant(scope);
  const existing = await TenantMemberModel.exists({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    $or: [
      { normalizedEmail: normalizeEmail(input.email) },
      { normalizedPhone: normalizePhone(input.phone) },
    ],
  });
  if (existing) throw ApiError.conflict("Possible duplicate tenant member detected");
  const member = await TenantMemberModel.create({
    ...input,
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    normalizedEmail: normalizeEmail(input.email),
    normalizedPhone: normalizePhone(input.phone),
    createdByUserId: actor(request),
    updatedByUserId: actor(request),
  });
  await audit(scope, request, "tenant_portal.member_created", {
    tenantMemberId: member._id.toString(),
  });
  return serialize(member.toObject());
}

export async function updatePortalMember(
  scope: Scope,
  memberId: string,
  input: MemberUpdate,
  request: Request,
) {
  await getTenant(scope);
  const update: Record<string, unknown> = { ...input, updatedByUserId: actor(request) };
  if (input.email) update.normalizedEmail = normalizeEmail(input.email);
  if (input.phone) update.normalizedPhone = normalizePhone(input.phone);
  const result = await TenantMemberModel.updateOne(
    {
      _id: oid(memberId),
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantId(scope)),
    },
    { $set: update },
  );
  if (result.matchedCount === 0) throw ApiError.notFound("Tenant member not found");
  await audit(scope, request, "tenant_portal.member_updated", { tenantMemberId: memberId });
  return getTenantPortalDashboard(scope);
}

export async function assignPortalSeat(scope: Scope, input: SeatAssignmentInput, request: Request) {
  const bundle = await activeAgreement(scope);
  if (!bundle?.agreement?.allocationId || !bundle.allocation) {
    throw ApiError.badRequest("Active allocation is required before assigning seats");
  }
  const allowedSeatIds = new Set(
    bundle.allocation.resourceSnapshot.seatIds.map((seatId) => seatId.toString()),
  );
  if (!allowedSeatIds.has(input.seatId)) {
    throw ApiError.forbidden("Seat is outside the tenant company's active allocation");
  }
  const member = await TenantMemberModel.findOne({
    _id: oid(input.tenantMemberId),
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    accessStatus: TenantMemberAccessStatus.Active,
    archivedAt: { $exists: false },
  }).lean();
  if (!member) throw ApiError.notFound("Active tenant member not found");
  await TenantSeatAssignmentModel.updateMany(
    {
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantId(scope)),
      $or: [{ seatId: oid(input.seatId) }, { tenantMemberId: oid(input.tenantMemberId) }],
      unassignedAt: { $exists: false },
    },
    { $set: { unassignedAt: new Date() } },
  );
  const assignment = await TenantSeatAssignmentModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    agreementId: bundle.agreement._id,
    allocationId: bundle.allocation._id,
    seatId: oid(input.seatId),
    tenantMemberId: oid(input.tenantMemberId),
    createdByUserId: actor(request),
  });
  await audit(scope, request, "tenant_portal.seat_assigned", {
    tenantMemberId: input.tenantMemberId,
    seatId: input.seatId,
  });
  return serialize(assignment.toObject());
}

export async function submitPaymentReference(
  scope: Scope,
  input: PaymentReferenceInput,
  request: Request,
) {
  await getTenant(scope);
  if (input.invoiceId) {
    const invoice = await InvoiceModel.exists({
      _id: oid(input.invoiceId),
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantId(scope)),
    });
    if (!invoice) throw ApiError.notFound("Invoice not found");
  }
  const record = await TenantPortalRequestModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    requestedByUserId: actor(request),
    type: "PAYMENT_REFERENCE",
    status: "SUBMITTED",
    message: input.notes ?? `Payment reference ${input.reference} submitted`,
    metadata: {
      invoiceId: input.invoiceId,
      amountPaise: input.amountPaise,
      reference: input.reference,
      paidAt: input.paidAt,
    },
  });
  await audit(scope, request, "tenant_portal.payment_reference_submitted", {
    requestId: record._id.toString(),
    invoiceId: input.invoiceId,
    amountPaise: input.amountPaise,
  });
  return serialize(record.toObject());
}

export async function requestAdditionalSpace(
  scope: Scope,
  input: AdditionalSpaceRequest,
  request: Request,
) {
  await getTenant(scope);
  const record = await TenantPortalRequestModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    requestedByUserId: actor(request),
    type: "ADDITIONAL_SPACE",
    status: "SUBMITTED",
    message: input.message,
    metadata: {
      seats: input.seats,
      cabinPreference: input.cabinPreference,
      targetDate: input.targetDate,
    },
  });
  await audit(scope, request, "tenant_portal.additional_space_requested", {
    requestId: record._id.toString(),
  });
  return serialize(record.toObject());
}

export async function requestMoveOut(scope: Scope, input: MoveOutRequest, request: Request) {
  await getTenant(scope);
  await TenantCompanyModel.updateOne(
    { _id: oid(tenantId(scope)), operatorId: operatorOid(scope) },
    { $set: { status: TenantCompanyStatus.MoveOutRequested } },
  );
  const record = await TenantPortalRequestModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(tenantId(scope)),
    requestedByUserId: actor(request),
    type: "MOVE_OUT",
    status: "SUBMITTED",
    message: input.reason,
    metadata: { requestedMoveOutDate: input.requestedMoveOutDate },
  });
  await audit(scope, request, "tenant_portal.move_out_requested", {
    requestId: record._id.toString(),
    requestedMoveOutDate: input.requestedMoveOutDate,
  });
  return serialize(record.toObject());
}

export async function getNotificationPreferences(scope: Scope, request: Request) {
  const userId = request.auth?.userId;
  if (!userId) throw ApiError.unauthorized();
  const preferences = await TenantNotificationPreferenceModel.findOneAndUpdate(
    { operatorId: operatorOid(scope), userId: oid(userId) },
    {
      $setOnInsert: {
        operatorId: operatorOid(scope),
        tenantCompanyId: oid(tenantId(scope)),
        userId: oid(userId),
        emailInvoices: true,
        emailPayments: true,
        emailKyc: true,
        emailAnnouncements: false,
      },
    },
    { new: true, upsert: true },
  ).lean();
  return serialize(preferences);
}

export async function updateNotificationPreferences(
  scope: Scope,
  input: NotificationPreferences,
  request: Request,
) {
  const userId = request.auth?.userId;
  if (!userId) throw ApiError.unauthorized();
  const preferences = await TenantNotificationPreferenceModel.findOneAndUpdate(
    { operatorId: operatorOid(scope), userId: oid(userId) },
    {
      $set: {
        ...input,
        tenantCompanyId: oid(tenantId(scope)),
      },
      $setOnInsert: {
        operatorId: operatorOid(scope),
        userId: oid(userId),
      },
    },
    { new: true, upsert: true },
  ).lean();
  await audit(scope, request, "tenant_portal.notification_preferences_updated", {});
  return serialize(preferences);
}
