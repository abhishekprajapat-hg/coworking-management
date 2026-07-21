import crypto from "node:crypto";
import path from "node:path";
import { Types } from "mongoose";
import { DocumentStatus, KycRequirementType, KycState } from "@the-office-on-rent/shared";
import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "../../http/api-error.js";
import { recordAuditEvent } from "../security/audit.service.js";
import { TenantCompanyModel } from "../tenants/tenant.models.js";
import { NoopMalwareScanner, type MalwareScanner } from "./malware-scanner.js";
import {
  DocumentModel,
  DocumentVersionModel,
  KycNotificationModel,
  KycRequirementModel,
  KycSubmissionModel,
} from "./kyc.models.js";
import type { PrivateStorage } from "./storage.js";
import { createObjectKey } from "./storage.js";
import { validateUpload } from "./file-validation.js";
import type { requirementSchema, transitionSchema, uploadSchema } from "./kyc.validation.js";

type Scope = NonNullable<Express.Request["scope"]>;
type RequirementInput = z.infer<typeof requirementSchema>;
type UploadInput = z.infer<typeof uploadSchema>;
type TransitionInput = z.infer<typeof transitionSchema>;

function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) throw ApiError.badRequest("Invalid identifier");
  return new Types.ObjectId(id);
}

function operatorId(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
  return scope.operatorId;
}

function signPayload(payload: string, secret: string) {
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

function parseSignedDownloadToken(token: string, secret: string) {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) throw ApiError.unauthorized("Invalid download token");
  const expected = signPayload(payload, secret);
  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(signature);
  if (
    expectedBuffer.length !== signatureBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
  ) {
    throw ApiError.unauthorized("Invalid download token");
  }
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      documentId: string;
      tenantCompanyId: string;
      exp: number;
    };
  } catch {
    throw ApiError.unauthorized("Invalid download token");
  }
}

function serialize(document: Record<string, unknown>) {
  const { _id, __v: _version, storageKey: _storageKey, ...rest } = document;
  return { ...rest, id: (_id as Types.ObjectId).toString() };
}

async function assertTenantAccess(scope: Scope, tenantCompanyId: string) {
  const tenant = await TenantCompanyModel.findOne({
    _id: oid(tenantCompanyId),
    operatorId: oid(operatorId(scope)),
  }).lean();
  if (!tenant) throw ApiError.notFound("Tenant company not found");
  if (scope.tenantId && scope.tenantId !== tenantCompanyId) {
    throw ApiError.forbidden("Tenant users cannot access another tenant company");
  }
  return tenant;
}

async function notify(scope: Scope, tenantCompanyId: string, title: string, message: string) {
  await KycNotificationModel.create({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(tenantCompanyId),
    title,
    message,
  });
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

async function getOrCreateSubmission(scope: Scope, tenantCompanyId: string) {
  await assertTenantAccess(scope, tenantCompanyId);
  return KycSubmissionModel.findOneAndUpdate(
    { operatorId: oid(operatorId(scope)), tenantCompanyId: oid(tenantCompanyId) },
    {
      $setOnInsert: {
        operatorId: oid(operatorId(scope)),
        tenantCompanyId: oid(tenantCompanyId),
        state: KycState.NotStarted,
        progressPercent: 0,
      },
    },
    { new: true, upsert: true },
  );
}

async function recalculateProgress(scope: Scope, tenantCompanyId: string) {
  const requirements = await KycRequirementModel.find({
    operatorId: oid(operatorId(scope)),
    active: true,
    required: true,
  }).lean();
  const docs = await DocumentModel.find({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(tenantCompanyId),
    archivedAt: { $exists: false },
  }).lean();
  const uploaded = new Set(docs.map((doc) => doc.requirementId.toString()));
  const progressPercent = requirements.length
    ? Math.round(
        (requirements.filter((req) => uploaded.has(req._id.toString())).length /
          requirements.length) *
          100,
      )
    : 100;
  await KycSubmissionModel.updateOne(
    { operatorId: oid(operatorId(scope)), tenantCompanyId: oid(tenantCompanyId) },
    { $set: { progressPercent } },
  );
  return progressPercent;
}

export async function seedDefaultRequirements(operatorIdValue: string) {
  const defaults = [
    [KycRequirementType.CompanyPan, "Company PAN", 365],
    [KycRequirementType.GstCertificate, "GST certificate", 365],
    [KycRequirementType.CertificateOfIncorporation, "Certificate of incorporation", undefined],
    [KycRequirementType.AuthorizedPersonPan, "Authorized person PAN", 365],
    [KycRequirementType.AuthorizedPersonIdentityProof, "Authorized person identity proof", 365],
    [KycRequirementType.AddressProof, "Address proof", 365],
    [KycRequirementType.EmployeeIdentityProof, "Employee identity proof", 365],
    [KycRequirementType.SignedAgreement, "Signed agreement", undefined],
    [KycRequirementType.Other, "Other documents", undefined],
  ] as const;
  await KycRequirementModel.bulkWrite(
    defaults.map(([code, label, expiresAfterDays]) => ({
      updateOne: {
        filter: { operatorId: oid(operatorIdValue), code },
        update: {
          $set: {
            operatorId: oid(operatorIdValue),
            code,
            label,
            required: code !== KycRequirementType.Other,
            appliesTo: code === KycRequirementType.EmployeeIdentityProof ? "MEMBER" : "COMPANY",
            allowedExtensions: [".pdf", ".png", ".jpg", ".jpeg"],
            allowedMimeTypes: ["application/pdf", "image/png", "image/jpeg"],
            maxFileSizeBytes: 5_000_000,
            expiresAfterDays,
            active: true,
          },
        },
        upsert: true,
      },
    })),
  );
}

export async function listRequirements(scope: Scope) {
  const requirements = await KycRequirementModel.find({
    operatorId: oid(operatorId(scope)),
    active: true,
  })
    .sort({ label: 1 })
    .lean();
  return requirements.map(serialize);
}

export async function upsertRequirement(scope: Scope, input: RequirementInput, request: Request) {
  const requirement = await KycRequirementModel.findOneAndUpdate(
    { operatorId: oid(operatorId(scope)), code: input.code },
    { $set: { ...input, operatorId: oid(operatorId(scope)) } },
    { new: true, upsert: true },
  );
  await audit(request, "kyc.requirement_upserted", {
    requirementId: requirement._id.toString(),
    code: input.code,
  });
  return serialize(requirement.toObject());
}

export async function getChecklist(scope: Scope, tenantCompanyId: string) {
  const submission = await getOrCreateSubmission(scope, tenantCompanyId);
  const [requirements, documents, notifications] = await Promise.all([
    listRequirements(scope),
    DocumentModel.find({
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
      archivedAt: { $exists: false },
    }).lean(),
    KycNotificationModel.find({
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);
  const versions = await DocumentVersionModel.find({
    documentId: { $in: documents.map((document) => document._id) },
  })
    .sort({ versionNumber: -1 })
    .lean();
  const versionsByDocument = new Map<string, unknown[]>();
  for (const version of versions) {
    const key = version.documentId.toString();
    versionsByDocument.set(key, [...(versionsByDocument.get(key) ?? []), serialize(version)]);
  }
  return {
    submission: serialize(submission.toObject()),
    requirements,
    documents: documents.map((document) => ({
      ...serialize(document),
      versions: versionsByDocument.get(document._id.toString()) ?? [],
    })),
    notifications: notifications.map(serialize),
  };
}

export async function uploadDocument(
  scope: Scope,
  tenantCompanyId: string,
  input: UploadInput,
  storage: PrivateStorage,
  request: Request,
  scanner: MalwareScanner = new NoopMalwareScanner(),
) {
  const submission = await getOrCreateSubmission(scope, tenantCompanyId);
  const requirement = await KycRequirementModel.findOne({
    _id: oid(input.requirementId),
    operatorId: oid(operatorId(scope)),
    active: true,
  });
  if (!requirement) throw ApiError.notFound("KYC requirement not found");
  const buffer = Buffer.from(input.contentBase64, "base64");
  const { extension, detectedMime } = validateUpload({
    fileName: input.fileName,
    buffer,
    allowedExtensions: requirement.allowedExtensions,
    allowedMimeTypes: requirement.allowedMimeTypes,
    maxFileSizeBytes: requirement.maxFileSizeBytes,
  });
  const scan = await scanner.scan({ buffer, fileName: input.fileName });
  if (scan.status !== "CLEAN") throw ApiError.badRequest("Uploaded file failed malware scanning");
  const objectKey = createObjectKey(extension);
  const stored = await storage.putObject({ key: objectKey, buffer });
  const document = await DocumentModel.findOneAndUpdate(
    {
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
      requirementId: requirement._id,
    },
    {
      $setOnInsert: {
        operatorId: oid(operatorId(scope)),
        tenantCompanyId: oid(tenantCompanyId),
        kycSubmissionId: submission._id,
        requirementId: requirement._id,
        requirementCode: requirement.code,
        displayName: requirement.label,
      },
      $set: {
        status: DocumentStatus.Uploaded,
        expiryDate:
          input.expiryDate ??
          (requirement.expiresAfterDays
            ? new Date(Date.now() + requirement.expiresAfterDays * 86_400_000)
            : undefined),
      },
    },
    { new: true, upsert: true },
  );
  const versionCount = await DocumentVersionModel.countDocuments({ documentId: document._id });
  const version = await DocumentVersionModel.create({
    operatorId: oid(operatorId(scope)),
    documentId: document._id,
    versionNumber: versionCount + 1,
    originalFileName: path.basename(input.fileName),
    storageKey: stored.key,
    fileSizeBytes: stored.size,
    mimeType: detectedMime,
    extension,
    sha256: stored.sha256,
    malwareScanStatus: scan.status,
    uploadedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  });
  document.currentVersionId = version._id;
  await document.save();
  const progressPercent = await recalculateProgress(scope, tenantCompanyId);
  await KycSubmissionModel.updateOne(
    { _id: submission._id, state: KycState.NotStarted },
    { $set: { state: KycState.Submitted, submittedAt: new Date(), progressPercent } },
  );
  await notify(
    scope,
    tenantCompanyId,
    "KYC document uploaded",
    `${requirement.label} was uploaded.`,
  );
  await audit(request, "kyc.document_uploaded", {
    tenantCompanyId,
    documentId: document._id.toString(),
    version: version.versionNumber,
  });
  return getChecklist(scope, tenantCompanyId);
}

export async function createDownloadToken(
  scope: Scope,
  tenantCompanyId: string,
  documentId: string,
  request: Request,
  tokenSecret: string,
) {
  await assertTenantAccess(scope, tenantCompanyId);
  const document = await DocumentModel.findOne({
    _id: oid(documentId),
    tenantCompanyId: oid(tenantCompanyId),
    operatorId: oid(operatorId(scope)),
  }).lean();
  if (!document?.currentVersionId) throw ApiError.notFound("Document not found");
  const payload = Buffer.from(
    JSON.stringify({
      documentId,
      tenantCompanyId,
      nonce: crypto.randomBytes(12).toString("hex"),
      exp: Date.now() + 5 * 60_000,
    }),
  ).toString("base64url");
  const token = `${payload}.${signPayload(payload, tokenSecret)}`;
  await audit(request, "kyc.document_view_token_created", { tenantCompanyId, documentId });
  return { downloadToken: token, expiresInSeconds: 300 };
}

export async function downloadDocument(
  scope: Scope,
  token: string,
  storage: PrivateStorage,
  request: Request,
  tokenSecret: string,
) {
  const parsed = parseSignedDownloadToken(token, tokenSecret);
  if (parsed.exp < Date.now()) throw ApiError.unauthorized("Download token expired");
  await assertTenantAccess(scope, parsed.tenantCompanyId);
  const document = await DocumentModel.findOne({
    _id: oid(parsed.documentId),
    tenantCompanyId: oid(parsed.tenantCompanyId),
    operatorId: oid(operatorId(scope)),
  }).lean();
  if (!document?.currentVersionId) throw ApiError.notFound("Document not found");
  const version = await DocumentVersionModel.findById(document.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Document version not found");
  await audit(request, "kyc.document_downloaded", {
    tenantCompanyId: parsed.tenantCompanyId,
    documentId: parsed.documentId,
  });
  return {
    stream: await storage.getObject(version.storageKey),
    fileName: version.originalFileName,
    mimeType: version.mimeType,
  };
}

export async function transitionSubmission(
  scope: Scope,
  tenantCompanyId: string,
  input: TransitionInput,
  request: Request,
) {
  const submission = await getOrCreateSubmission(scope, tenantCompanyId);
  const now = new Date();
  const statesRequiringRemarks: KycState[] = [KycState.Rejected, KycState.MoreInfoRequired];
  if (statesRequiringRemarks.includes(input.state) && !input.remarks?.trim()) {
    throw ApiError.badRequest(
      "Reviewer remarks are mandatory for rejection or information requests",
    );
  }
  const allowed: Record<KycState, KycState[]> = {
    [KycState.NotStarted]: [KycState.Submitted],
    [KycState.Submitted]: [KycState.UnderReview, KycState.MoreInfoRequired],
    [KycState.UnderReview]: [KycState.Approved, KycState.Rejected, KycState.MoreInfoRequired],
    [KycState.MoreInfoRequired]: [KycState.Submitted, KycState.UnderReview],
    [KycState.Approved]: [KycState.Expired],
    [KycState.Rejected]: [KycState.Submitted],
    [KycState.Expired]: [KycState.Submitted],
  };
  if (!allowed[submission.state].includes(input.state)) {
    throw ApiError.badRequest(`Cannot move KYC from ${submission.state} to ${input.state}`);
  }
  submission.state = input.state;
  submission.reviewerRemarks = input.remarks;
  submission.assignedReviewerUserId = input.assignedReviewerUserId
    ? oid(input.assignedReviewerUserId)
    : submission.assignedReviewerUserId;
  submission.reviewerUserId = request.auth?.userId ? oid(request.auth.userId) : undefined;
  submission.reviewedAt = now;
  if (input.state === KycState.UnderReview) submission.reviewedAt = now;
  if (input.state === KycState.Approved) {
    submission.approvedAt = now;
    const docs = await DocumentModel.find({
      tenantCompanyId: oid(tenantCompanyId),
      operatorId: oid(operatorId(scope)),
    }).lean();
    const expiryDates = docs
      .map((doc) => doc.expiryDate)
      .filter((date): date is Date => Boolean(date));
    submission.expiresAt = expiryDates.length
      ? new Date(Math.min(...expiryDates.map((date) => date.getTime())))
      : undefined;
  }
  if (input.state === KycState.Rejected) submission.rejectedAt = now;
  await submission.save();
  await notify(
    scope,
    tenantCompanyId,
    `KYC ${input.state}`,
    input.remarks ?? `KYC moved to ${input.state}.`,
  );
  await audit(request, `kyc.${input.state.toLowerCase()}`, {
    tenantCompanyId,
    remarks: input.remarks ? "[REDACTED]" : undefined,
  });
  return getChecklist(scope, tenantCompanyId);
}

export async function reviewQueue(scope: Scope) {
  const submissions = await KycSubmissionModel.find({
    operatorId: oid(operatorId(scope)),
    state: { $in: [KycState.Submitted, KycState.UnderReview, KycState.MoreInfoRequired] },
  })
    .sort({ updatedAt: 1 })
    .lean();
  return submissions.map(serialize);
}
