import path from "node:path";
import { Types } from "mongoose";
import {
  AgreementState,
  AllocationState,
  ChecklistItemStatus,
  InventoryLockKind,
  KycState,
  QuotationState,
  ReservationState,
  SignatureStatus,
  TenantCompanyStatus,
} from "@the-office-on-rent/shared";
import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "../../http/api-error.js";
import {
  AllocationModel,
  InventoryLockModel,
  QuotationModel,
  QuotationVersionModel,
  ReservationModel,
} from "../commercial/commercial.models.js";
import { KycSubmissionModel } from "../kyc/kyc.models.js";
import { LocalPrivateStorage, createObjectKey } from "../kyc/storage.js";
import { recordAuditEvent } from "../security/audit.service.js";
import { TenantCompanyModel } from "../tenants/tenant.models.js";
import {
  AgreementChecklistModel,
  AgreementDocumentModel,
  AgreementEventModel,
  AgreementModel,
  AgreementPrerequisiteConfigModel,
  AgreementVersionModel,
  RentEscalationModel,
} from "./agreement.models.js";
import type {
  activationSchema,
  agreementCreateSchema,
  agreementTransitionSchema,
  checklistSchema,
  prerequisiteConfigSchema,
  renewalSchema,
  signedDocumentSchema,
  terminationSchema,
} from "./agreement.validation.js";
import { ManualSignatureProvider, type SignatureProvider } from "./signature-provider.js";

type Scope = NonNullable<Express.Request["scope"]>;
type AgreementCreateInput = z.infer<typeof agreementCreateSchema>;
type AgreementTransitionInput = z.infer<typeof agreementTransitionSchema>;
type SignedDocumentInput = z.infer<typeof signedDocumentSchema>;
type ActivationInput = z.infer<typeof activationSchema>;
type ChecklistInput = z.infer<typeof checklistSchema>;
type RenewalInput = z.infer<typeof renewalSchema>;
type TerminationInput = z.infer<typeof terminationSchema>;
type PrerequisiteConfigInput = z.infer<typeof prerequisiteConfigSchema>;

const storage = new LocalPrivateStorage(
  path.resolve(process.cwd(), ".private-storage", "agreements"),
);
const signatureProvider: SignatureProvider = new ManualSignatureProvider();

function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(id);
}

function operatorId(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return scope.operatorId;
}

function assertTenantAllowed(scope: Scope, tenantCompanyId: string) {
  if (scope.tenantId && scope.tenantId !== tenantCompanyId) {
    throw ApiError.forbidden("Tenant company is outside authenticated scope");
  }
}

function assertLocationAllowed(scope: Scope, locationId: string) {
  if (scope.locationIds.length > 0 && !scope.locationIds.includes(locationId)) {
    throw ApiError.forbidden("Location is outside authenticated scope");
  }
}

function serialize<T extends { _id: Types.ObjectId; [key: string]: unknown }>(document: T) {
  const { _id, __v: _version, storageKey: _storageKey, ...rest } = document;
  return { ...rest, id: _id.toString() };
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

async function timeline(
  request: Request,
  agreementId: Types.ObjectId,
  tenantCompanyId: Types.ObjectId,
  action: string,
  message: string,
  metadata: Record<string, unknown> = {},
) {
  await AgreementEventModel.create({
    operatorId: oid(operatorId(request.scope!)),
    agreementId,
    tenantCompanyId,
    actorUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
    action,
    message,
    metadata,
  });
  await audit(request, action, { agreementId: agreementId.toString(), ...metadata });
}

function assertDates(startDate: Date, endDate: Date) {
  if (endDate <= startDate)
    throw ApiError.badRequest("Agreement end date must be after start date");
}

function noticeDeadline(endDate: Date, noticePeriodDays: number) {
  return new Date(endDate.getTime() - noticePeriodDays * 86_400_000);
}

async function getConfig(scope: Scope) {
  const op = oid(operatorId(scope));
  return (
    (await AgreementPrerequisiteConfigModel.findOne({ operatorId: op }).lean()) ??
    (await AgreementPrerequisiteConfigModel.create({
      operatorId: op,
      requireKycApproved: true,
      requireDepositPaid: true,
      moveInChecklist: ["Documents verified", "Access cards issued"],
      moveOutChecklist: ["Keys returned", "Inventory inspected"],
    }))
  );
}

async function createChecklist(
  operator: Types.ObjectId,
  agreementId: Types.ObjectId,
  tenantCompanyId: Types.ObjectId,
  phase: "MOVE_IN" | "MOVE_OUT",
  labels: string[],
) {
  await AgreementChecklistModel.bulkWrite(
    labels.map((label, index) => ({
      updateOne: {
        filter: { operatorId: operator, agreementId, phase, key: `${phase}-${index + 1}` },
        update: {
          $setOnInsert: {
            operatorId: operator,
            agreementId,
            tenantCompanyId,
            phase,
            key: `${phase}-${index + 1}`,
            label,
            status: ChecklistItemStatus.Pending,
          },
        },
        upsert: true,
      },
    })),
  );
}

async function getAgreementDocument(scope: Scope, agreementId: string) {
  const agreement = await AgreementModel.findOne({
    _id: oid(agreementId),
    operatorId: oid(operatorId(scope)),
  });
  if (!agreement) throw ApiError.notFound("Agreement not found");
  assertTenantAllowed(scope, agreement.tenantCompanyId.toString());
  assertLocationAllowed(scope, agreement.locationId.toString());
  return agreement;
}

export async function listAgreements(scope: Scope) {
  await createExpiryEvents(scope);
  const query: Record<string, unknown> = { operatorId: oid(operatorId(scope)) };
  if (scope.tenantId) query.tenantCompanyId = oid(scope.tenantId);
  const agreements = await AgreementModel.find(query).sort({ updatedAt: -1 }).lean();
  return agreements.map(serialize);
}

export async function getAgreement(scope: Scope, agreementId: string) {
  await createExpiryEvents(scope);
  const agreement = await getAgreementDocument(scope, agreementId);
  const [versions, documents, moveIn, moveOut, events, escalations] = await Promise.all([
    AgreementVersionModel.find({ agreementId: agreement._id }).sort({ versionNumber: -1 }).lean(),
    AgreementDocumentModel.find({ agreementId: agreement._id }).sort({ createdAt: -1 }).lean(),
    AgreementChecklistModel.find({ agreementId: agreement._id, phase: "MOVE_IN" })
      .sort({ key: 1 })
      .lean(),
    AgreementChecklistModel.find({ agreementId: agreement._id, phase: "MOVE_OUT" })
      .sort({ key: 1 })
      .lean(),
    AgreementEventModel.find({ agreementId: agreement._id }).sort({ createdAt: -1 }).lean(),
    RentEscalationModel.find({ agreementId: agreement._id }).sort({ effectiveDate: 1 }).lean(),
  ]);
  return {
    ...serialize(agreement.toObject()),
    versions: versions.map(serialize),
    documents: documents.map(serialize),
    moveInChecklist: moveIn.map(serialize),
    moveOutChecklist: moveOut.map(serialize),
    events: events.map(serialize),
    escalations: escalations.map(serialize),
  };
}

export async function upsertPrerequisiteConfig(
  scope: Scope,
  input: PrerequisiteConfigInput,
  request: Request,
) {
  const config = await AgreementPrerequisiteConfigModel.findOneAndUpdate(
    { operatorId: oid(operatorId(scope)) },
    { $set: { ...input, operatorId: oid(operatorId(scope)) } },
    { new: true, upsert: true },
  );
  await audit(request, "agreement.prerequisites_configured", { configId: config._id.toString() });
  return serialize(config.toObject());
}

export async function createAgreementFromQuotation(
  scope: Scope,
  input: AgreementCreateInput,
  request: Request,
) {
  const quotation = await QuotationModel.findOne({
    _id: oid(input.quotationId),
    operatorId: oid(operatorId(scope)),
    state: QuotationState.Accepted,
  }).lean();
  if (!quotation?.currentVersionId) throw ApiError.badRequest("Accepted quotation is required");
  assertTenantAllowed(scope, quotation.tenantCompanyId.toString());
  const version = await QuotationVersionModel.findById(quotation.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Quotation version not found");
  assertLocationAllowed(scope, version.resourceSnapshot.locationId.toString());
  assertDates(version.startDate, version.endDate);
  const existing = await AgreementModel.findOne({
    operatorId: oid(operatorId(scope)),
    quotationId: quotation._id,
    state: { $nin: [AgreementState.Terminated, AgreementState.Renewed] },
  }).lean();
  if (existing) throw ApiError.conflict("Agreement already exists for this quotation");
  const config = await getConfig(scope);
  const agreement = await AgreementModel.create({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: quotation.tenantCompanyId,
    locationId: version.resourceSnapshot.locationId,
    cabinId: version.resourceSnapshot.cabinId,
    seatIds: version.resourceSnapshot.seatIds,
    quotationId: quotation._id,
    quotationVersionId: version._id,
    reservationId: input.reservationId ? oid(input.reservationId) : undefined,
    state: AgreementState.Draft,
    signatureStatus: SignatureStatus.NotStarted,
    startDate: version.startDate,
    endDate: version.endDate,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
    updatedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  const agreementVersion = await AgreementVersionModel.create({
    operatorId: agreement.operatorId,
    agreementId: agreement._id,
    versionNumber: 1,
    stateSnapshot: AgreementState.Draft,
    resourceSnapshot: version.resourceSnapshot,
    commercialSnapshot: {
      currency: version.currency,
      agreedRentPaise: input.agreedRentPaise ?? version.subtotalPaise,
      securityDepositPaise: input.securityDepositPaise ?? version.securityDepositPaise,
      billingFrequency: input.billingFrequency,
      lockInMonths: input.lockInMonths,
      noticePeriodDays: input.noticePeriodDays,
      includedServices: input.includedServices,
      rentIncrementClause: input.rentIncrementClause,
      terms: input.terms,
      notes: input.notes,
    },
    quotationItems: version.items,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  agreement.currentVersionId = agreementVersion._id;
  await agreement.save();
  await createChecklist(
    agreement.operatorId,
    agreement._id,
    agreement.tenantCompanyId,
    "MOVE_IN",
    config.moveInChecklist,
  );
  await createChecklist(
    agreement.operatorId,
    agreement._id,
    agreement.tenantCompanyId,
    "MOVE_OUT",
    config.moveOutChecklist,
  );
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    "agreement.created",
    "Agreement created",
    {
      quotationId: input.quotationId,
    },
  );
  return getAgreement(scope, agreement._id.toString());
}

export async function transitionAgreement(
  scope: Scope,
  agreementId: string,
  input: AgreementTransitionInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  const allowed: Record<AgreementState, AgreementState[]> = {
    [AgreementState.Draft]: [AgreementState.SentForSignature],
    [AgreementState.SentForSignature]: [AgreementState.Signed, AgreementState.Terminated],
    [AgreementState.Signed]: [AgreementState.Active, AgreementState.Terminated],
    [AgreementState.Active]: [
      AgreementState.Expiring,
      AgreementState.Terminated,
      AgreementState.Renewed,
    ],
    [AgreementState.Expiring]: [
      AgreementState.Renewed,
      AgreementState.Expired,
      AgreementState.Terminated,
    ],
    [AgreementState.Expired]: [AgreementState.Renewed],
    [AgreementState.Terminated]: [],
    [AgreementState.Renewed]: [],
  };
  if (!allowed[agreement.state].includes(input.state)) {
    throw ApiError.badRequest(`Cannot move agreement from ${agreement.state} to ${input.state}`);
  }
  if (input.state === AgreementState.SentForSignature) {
    const tenant = await TenantCompanyModel.findById(agreement.tenantCompanyId).lean();
    await signatureProvider.sendForSignature({
      agreementId,
      signerName: tenant?.authorizedContact.name ?? "Authorized signer",
      signerEmail: tenant?.authorizedContact.email ?? "signer@example.invalid",
    });
    agreement.signatureStatus = SignatureStatus.Sent;
    agreement.sentForSignatureAt = new Date();
  }
  if (input.state === AgreementState.Signed) {
    agreement.signatureStatus = SignatureStatus.Signed;
    agreement.signedAt = new Date();
  }
  agreement.state = input.state;
  agreement.updatedByUserId = request.auth?.userId ? oid(request.auth.userId) : undefined;
  await agreement.save();
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    `agreement.${input.state.toLowerCase()}`,
    `Agreement moved to ${input.state}`,
  );
  return getAgreement(scope, agreementId);
}

export async function uploadSignedDocument(
  scope: Scope,
  agreementId: string,
  input: SignedDocumentInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  const buffer = Buffer.from(input.contentBase64, "base64");
  if (!input.fileName.toLowerCase().endsWith(".pdf")) {
    throw ApiError.badRequest("Agreement documents must be PDF files");
  }
  if (!buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw ApiError.badRequest("Agreement document content must be a PDF");
  }
  const stored = await storage.putObject({ key: createObjectKey(".pdf"), buffer });
  const document = await AgreementDocumentModel.create({
    operatorId: agreement.operatorId,
    agreementId: agreement._id,
    originalFileName: path.basename(input.fileName),
    storageKey: stored.key,
    fileSizeBytes: stored.size,
    mimeType: "application/pdf",
    sha256: stored.sha256,
    uploadedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  await signatureProvider.markManuallySigned(agreementId);
  agreement.signatureStatus = SignatureStatus.Signed;
  agreement.state = AgreementState.Signed;
  agreement.signedAt = new Date();
  await agreement.save();
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    "agreement.signed_document_uploaded",
    "Signed agreement uploaded",
  );
  return serialize(document.toObject());
}

async function assertInventoryStillHeld(
  agreement: Awaited<ReturnType<typeof getAgreementDocument>>,
) {
  if (agreement.allocationId) {
    const allocation = await AllocationModel.findOne({
      _id: agreement.allocationId,
      operatorId: agreement.operatorId,
      state: { $in: [AllocationState.Scheduled, AllocationState.Active] },
    }).lean();
    if (!allocation) throw ApiError.conflict("Agreement allocation is no longer available");
    const activeLockCount = await InventoryLockModel.countDocuments({
      ownerKind: InventoryLockKind.Allocation,
      ownerId: allocation._id,
      active: true,
    });
    if (activeLockCount < allocation.resourceSnapshot.seatIds.length) {
      throw ApiError.conflict("Agreement allocation inventory is no longer held");
    }
    return;
  }
  if (agreement.reservationId) {
    const reservation = await ReservationModel.findOne({
      _id: agreement.reservationId,
      operatorId: agreement.operatorId,
      state: { $in: [ReservationState.Active, ReservationState.Pending] },
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!reservation) throw ApiError.conflict("Agreement reservation is no longer available");
    const activeLockCount = await InventoryLockModel.countDocuments({
      ownerKind: InventoryLockKind.Reservation,
      ownerId: reservation._id,
      active: true,
    });
    if (activeLockCount < reservation.resourceSnapshot.seatIds.length) {
      throw ApiError.conflict("Agreement reservation inventory is no longer held");
    }
    return;
  }
  throw ApiError.conflict("Agreement requires a reservation or allocation before activation");
}

export async function activateAgreement(
  scope: Scope,
  agreementId: string,
  input: ActivationInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  const activatableStates: AgreementState[] = [
    AgreementState.Signed,
    AgreementState.SentForSignature,
  ];
  if (!activatableStates.includes(agreement.state)) {
    throw ApiError.badRequest("Only signed agreements can be activated");
  }
  if (agreement.signatureStatus !== SignatureStatus.Signed) {
    throw ApiError.badRequest("Agreement is unsigned");
  }
  assertDates(agreement.startDate, agreement.endDate);
  const [config, latestVersion] = await Promise.all([
    getConfig(scope),
    AgreementVersionModel.findById(agreement.currentVersionId).lean(),
  ]);
  if (!latestVersion) throw ApiError.notFound("Agreement version not found");
  if (config.requireKycApproved) {
    const kyc = await KycSubmissionModel.findOne({
      operatorId: agreement.operatorId,
      tenantCompanyId: agreement.tenantCompanyId,
      state: KycState.Approved,
    }).lean();
    if (!kyc) throw ApiError.badRequest("Required KYC is incomplete");
  }
  const requiredDeposit =
    config.depositMinimumPaise ?? latestVersion.commercialSnapshot.securityDepositPaise;
  if (config.requireDepositPaid && input.depositPaidPaise < requiredDeposit) {
    throw ApiError.badRequest("Required deposit conditions are unmet");
  }
  await assertInventoryStillHeld(agreement);
  if (agreement.reservationId && !agreement.allocationId) {
    const reservation = await ReservationModel.findById(agreement.reservationId);
    if (!reservation) throw ApiError.conflict("Reservation is no longer available");
    let allocation = await AllocationModel.findById(reservation.allocationId);
    if (!allocation) {
      allocation = await AllocationModel.create({
        operatorId: reservation.operatorId,
        tenantCompanyId: reservation.tenantCompanyId,
        reservationId: reservation._id,
        quotationId: reservation.quotationId,
        quotationVersionId: reservation.quotationVersionId,
        state:
          reservation.startDate > new Date() ? AllocationState.Scheduled : AllocationState.Active,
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
    }
    agreement.allocationId = allocation._id;
  }
  agreement.state = AgreementState.Active;
  agreement.activatedAt = new Date();
  agreement.expiringAt = noticeDeadline(
    agreement.endDate,
    latestVersion.commercialSnapshot.noticePeriodDays,
  );
  await agreement.save();
  await TenantCompanyModel.updateOne(
    { _id: agreement.tenantCompanyId, operatorId: agreement.operatorId },
    { $set: { status: TenantCompanyStatus.Active } },
  );
  await scheduleEscalation(
    agreement._id,
    agreement.operatorId,
    agreement.tenantCompanyId,
    latestVersion.commercialSnapshot.agreedRentPaise,
  );
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    "agreement.activated",
    "Agreement activated",
    {
      depositPaidPaise: input.depositPaidPaise,
    },
  );
  return getAgreement(scope, agreementId);
}

async function scheduleEscalation(
  agreementId: Types.ObjectId,
  operator: Types.ObjectId,
  tenantCompanyId: Types.ObjectId,
  rentPaise: number,
) {
  const agreement = await AgreementModel.findById(agreementId).lean();
  if (!agreement) return;
  const effectiveDate = new Date(agreement.startDate);
  effectiveDate.setUTCFullYear(effectiveDate.getUTCFullYear() + 1);
  if (effectiveDate <= agreement.endDate) {
    await RentEscalationModel.findOneAndUpdate(
      { operatorId: operator, agreementId, effectiveDate },
      {
        $setOnInsert: {
          operatorId: operator,
          agreementId,
          tenantCompanyId,
          effectiveDate,
          scheduledRentPaise: Math.round(rentPaise * 1.05),
          status: "SCHEDULED",
        },
      },
      { upsert: true },
    );
  }
}

export async function updateChecklist(
  scope: Scope,
  agreementId: string,
  phase: "MOVE_IN" | "MOVE_OUT",
  input: ChecklistInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  const item = await AgreementChecklistModel.findOneAndUpdate(
    { operatorId: agreement.operatorId, agreementId: agreement._id, phase, key: input.key },
    {
      $set: {
        status: input.status,
        completedAt: input.status === ChecklistItemStatus.Completed ? new Date() : undefined,
        completedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
      },
    },
    { new: true },
  );
  if (!item) throw ApiError.notFound("Checklist item not found");
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    `agreement.${phase.toLowerCase()}_checklist`,
    "Checklist updated",
    {
      key: input.key,
      status: input.status,
    },
  );
  return serialize(item.toObject());
}

export async function renewAgreement(
  scope: Scope,
  agreementId: string,
  input: RenewalInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  assertDates(input.startDate, input.endDate);
  const version = await AgreementVersionModel.findById(agreement.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Agreement version not found");
  const renewableStates: AgreementState[] = [
    AgreementState.Active,
    AgreementState.Expiring,
    AgreementState.Expired,
  ];
  if (!renewableStates.includes(agreement.state)) {
    throw ApiError.badRequest("Only active, expiring or expired agreements can be renewed");
  }
  agreement.state = AgreementState.Renewed;
  await agreement.save();
  const renewed = await AgreementModel.create({
    operatorId: agreement.operatorId,
    tenantCompanyId: agreement.tenantCompanyId,
    locationId: agreement.locationId,
    cabinId: agreement.cabinId,
    seatIds: agreement.seatIds,
    quotationId: agreement.quotationId,
    quotationVersionId: agreement.quotationVersionId,
    allocationId: agreement.allocationId,
    currentVersionId: undefined,
    state: AgreementState.Draft,
    signatureStatus: SignatureStatus.NotStarted,
    startDate: input.startDate,
    endDate: input.endDate,
    renewedFromAgreementId: agreement._id,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  const renewedVersion = await AgreementVersionModel.create({
    operatorId: renewed.operatorId,
    agreementId: renewed._id,
    versionNumber: 1,
    stateSnapshot: AgreementState.Draft,
    resourceSnapshot: version.resourceSnapshot,
    commercialSnapshot: {
      ...version.commercialSnapshot,
      agreedRentPaise: input.agreedRentPaise ?? version.commercialSnapshot.agreedRentPaise,
      securityDepositPaise:
        input.securityDepositPaise ?? version.commercialSnapshot.securityDepositPaise,
      rentIncrementClause:
        input.rentIncrementClause ?? version.commercialSnapshot.rentIncrementClause,
      notes: input.notes ?? version.commercialSnapshot.notes,
    },
    quotationItems: version.quotationItems,
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  renewed.currentVersionId = renewedVersion._id;
  await renewed.save();
  agreement.renewedToAgreementId = renewed._id;
  await agreement.save();
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    "agreement.renewed",
    "Agreement renewed",
    {
      renewedAgreementId: renewed._id.toString(),
    },
  );
  return getAgreement(scope, renewed._id.toString());
}

export async function terminateAgreement(
  scope: Scope,
  agreementId: string,
  input: TerminationInput,
  request: Request,
) {
  const agreement = await getAgreementDocument(scope, agreementId);
  const terminableStates: AgreementState[] = [AgreementState.Active, AgreementState.Expiring];
  if (!terminableStates.includes(agreement.state)) {
    throw ApiError.badRequest("Only active agreements can be terminated");
  }
  const version = await AgreementVersionModel.findById(agreement.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Agreement version not found");
  const earliestMoveOut = new Date(
    Date.now() + version.commercialSnapshot.noticePeriodDays * 86_400_000,
  );
  if (input.requestedMoveOutDate < earliestMoveOut) {
    throw ApiError.badRequest("Requested move-out date violates notice period");
  }
  agreement.state = AgreementState.Terminated;
  agreement.terminatedAt = new Date();
  await agreement.save();
  if (agreement.allocationId) {
    await AllocationModel.updateOne(
      { _id: agreement.allocationId, operatorId: agreement.operatorId },
      { $set: { state: AllocationState.Ended, endedAt: new Date() } },
    );
    await InventoryLockModel.updateMany(
      { ownerKind: InventoryLockKind.Allocation, ownerId: agreement.allocationId, active: true },
      { $set: { active: false, releasedAt: new Date() } },
    );
  }
  await timeline(
    request,
    agreement._id,
    agreement.tenantCompanyId,
    "agreement.terminated",
    "Agreement terminated",
    {
      requestedMoveOutDate: input.requestedMoveOutDate,
      reason: input.reason,
    },
  );
  return getAgreement(scope, agreementId);
}

export async function createExpiryEvents(scope: Scope) {
  const now = new Date();
  const expiring = await AgreementModel.find({
    operatorId: oid(operatorId(scope)),
    state: AgreementState.Active,
    expiringAt: { $lte: now },
    endDate: { $gt: now },
  });
  for (const agreement of expiring) {
    agreement.state = AgreementState.Expiring;
    await agreement.save();
    await AgreementEventModel.create({
      operatorId: agreement.operatorId,
      agreementId: agreement._id,
      tenantCompanyId: agreement.tenantCompanyId,
      action: "agreement.expiring",
      message: "Agreement entered notice window",
      metadata: {},
    });
  }
  const expired = await AgreementModel.find({
    operatorId: oid(operatorId(scope)),
    state: { $in: [AgreementState.Active, AgreementState.Expiring] },
    endDate: { $lte: now },
  });
  for (const agreement of expired) {
    agreement.state = AgreementState.Expired;
    agreement.expiredAt = now;
    await agreement.save();
    await AgreementEventModel.create({
      operatorId: agreement.operatorId,
      agreementId: agreement._id,
      tenantCompanyId: agreement.tenantCompanyId,
      action: "agreement.expired",
      message: "Agreement expired",
      metadata: {},
    });
  }
}
