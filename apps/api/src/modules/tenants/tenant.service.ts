import { Types, type FilterQuery } from "mongoose";
import {
  TenantCompanyStatus,
  TenantMemberAccessStatus,
  UserRole,
} from "@the-office-on-rent/shared";
import type { Request } from "express";
import type { z } from "zod";
import type { ApiEnv } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import { recordAuditEvent } from "../security/audit.service.js";
import { createInvitation } from "../security/auth.service.js";
import {
  TenantActivityModel,
  TenantCompanyModel,
  TenantMemberModel,
  type TenantCompanyDocument,
} from "./tenant.models.js";
import type {
  csvPreviewSchema,
  tenantCompanySchema,
  tenantCompanyUpdateSchema,
  tenantMemberSchema,
  tenantMemberUpdateSchema,
  tenantQuerySchema,
} from "./tenant.validation.js";

type Scope = NonNullable<Express.Request["scope"]>;
type TenantInput = z.infer<typeof tenantCompanySchema>;
type TenantUpdate = z.infer<typeof tenantCompanyUpdateSchema>;
type MemberInput = z.infer<typeof tenantMemberSchema>;
type MemberUpdate = z.infer<typeof tenantMemberUpdateSchema>;
type TenantQuery = z.infer<typeof tenantQuerySchema>;
type CsvPreview = z.infer<typeof csvPreviewSchema>;

function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid identifier");
  }
  return new Types.ObjectId(id);
}

function operatorId(scope: Scope) {
  if (!scope.operatorId) {
    throw ApiError.forbidden("Operator scope is required");
  }
  return scope.operatorId;
}

export function normalizeIdentifier(value?: string) {
  return value?.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function normalizePhone(value: string) {
  return value.replace(/\D/g, "");
}

function mask(value?: string) {
  if (!value) return undefined;
  if (value.length <= 4) return "*".repeat(value.length);
  return `${value.slice(0, 2)}${"*".repeat(Math.max(2, value.length - 4))}${value.slice(-2)}`;
}

function serializeTenant(document: Record<string, unknown>) {
  const { _id, __v: _version, pan, gstin, cin, ...rest } = document;
  return {
    ...rest,
    id: (_id as Types.ObjectId).toString(),
    panMasked: mask(pan as string | undefined),
    gstinMasked: mask(gstin as string | undefined),
    cinMasked: mask(cin as string | undefined),
  };
}

function serializeMember(document: Record<string, unknown>) {
  const { _id, __v: _version, ...rest } = document;
  return { ...rest, id: (_id as Types.ObjectId).toString() };
}

async function addActivity(input: {
  scope: Scope;
  request: Request;
  tenantCompanyId: string;
  tenantMemberId?: string;
  action: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  await TenantActivityModel.create({
    operatorId: oid(operatorId(input.scope)),
    tenantCompanyId: oid(input.tenantCompanyId),
    tenantMemberId: input.tenantMemberId ? oid(input.tenantMemberId) : undefined,
    actorUserId: input.request.auth?.userId ? oid(input.request.auth.userId) : undefined,
    action: input.action,
    message: input.message,
    metadata: input.metadata ?? {},
  });
  await recordAuditEvent({
    request: input.request,
    action: input.action,
    actorUserId: input.request.auth?.userId,
    operatorId: operatorId(input.scope),
    metadata: { tenantCompanyId: input.tenantCompanyId, tenantMemberId: input.tenantMemberId },
  });
}

async function assertTenantAccess(scope: Scope, tenantCompanyId: string) {
  const tenant = await TenantCompanyModel.findOne({
    _id: oid(tenantCompanyId),
    operatorId: oid(operatorId(scope)),
  }).lean();

  if (!tenant) {
    throw ApiError.notFound("Tenant company not found");
  }

  if (scope.tenantId && scope.tenantId !== tenantCompanyId) {
    throw ApiError.forbidden("Tenant users cannot access another tenant company");
  }

  return tenant;
}

async function findDuplicate(scope: Scope, input: Partial<TenantInput>, excludeId?: string) {
  const clauses: FilterQuery<TenantCompanyDocument>[] = [];
  if (input.gstin) clauses.push({ normalizedGstin: normalizeIdentifier(input.gstin) });
  if (input.pan) clauses.push({ normalizedPan: normalizeIdentifier(input.pan) });
  if (input.email) clauses.push({ normalizedEmail: normalizeEmail(input.email) });
  if (input.phone) clauses.push({ normalizedPhone: normalizePhone(input.phone) });

  if (clauses.length === 0) return null;

  return TenantCompanyModel.findOne({
    operatorId: oid(operatorId(scope)),
    ...(excludeId ? { _id: { $ne: oid(excludeId) } } : {}),
    $or: clauses,
  }).lean();
}

function normalizedTenant(input: TenantInput, actorUserId?: string) {
  return {
    ...input,
    normalizedEmail: normalizeEmail(input.email),
    normalizedPhone: normalizePhone(input.phone),
    normalizedPan: normalizeIdentifier(input.pan),
    normalizedGstin: normalizeIdentifier(input.gstin),
    normalizedCin: normalizeIdentifier(input.cin),
    createdByUserId: actorUserId ? oid(actorUserId) : undefined,
    updatedByUserId: actorUserId ? oid(actorUserId) : undefined,
  };
}

export async function listTenants(scope: Scope, query: TenantQuery) {
  const filter: Record<string, unknown> = { operatorId: oid(operatorId(scope)) };
  if (!query.includeArchived) filter.archivedAt = { $exists: false };
  if (query.status) filter.status = query.status;
  if (scope.tenantId) filter._id = oid(scope.tenantId);
  if (query.q) {
    filter.$or = [
      { legalName: { $regex: query.q, $options: "i" } },
      { displayName: { $regex: query.q, $options: "i" } },
      { email: { $regex: query.q, $options: "i" } },
      { phone: { $regex: query.q, $options: "i" } },
    ];
  }
  const [items, total] = await Promise.all([
    TenantCompanyModel.find(filter)
      .sort({ updatedAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    TenantCompanyModel.countDocuments(filter),
  ]);
  return { items: items.map(serializeTenant), total, page: query.page, limit: query.limit };
}

export async function getTenant(scope: Scope, tenantCompanyId: string) {
  const tenant = await assertTenantAccess(scope, tenantCompanyId);
  const [members, activity] = await Promise.all([
    TenantMemberModel.find({
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
      archivedAt: { $exists: false },
    }).lean(),
    TenantActivityModel.find({
      operatorId: oid(operatorId(scope)),
      tenantCompanyId: oid(tenantCompanyId),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  return {
    ...serializeTenant(tenant),
    members: members.map(serializeMember),
    activity: activity.map((event) => serializeMember(event)),
  };
}

export async function createTenant(scope: Scope, input: TenantInput, request: Request) {
  if (await findDuplicate(scope, input)) {
    throw ApiError.conflict("Possible duplicate tenant company detected");
  }

  const tenant = await TenantCompanyModel.create({
    ...normalizedTenant(input, request.auth?.userId),
    operatorId: oid(operatorId(scope)),
  });
  await addActivity({
    scope,
    request,
    tenantCompanyId: tenant._id.toString(),
    action: "tenant.company_created",
    message: "Tenant company created",
  });
  return getTenant(scope, tenant._id.toString());
}

export async function updateTenant(
  scope: Scope,
  tenantCompanyId: string,
  input: TenantUpdate,
  request: Request,
) {
  await assertTenantAccess(scope, tenantCompanyId);
  if (await findDuplicate(scope, input, tenantCompanyId)) {
    throw ApiError.conflict("Possible duplicate tenant company detected");
  }

  const update: Record<string, unknown> = {
    ...input,
    updatedByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
  };
  if (input.email) update.normalizedEmail = normalizeEmail(input.email);
  if (input.phone) update.normalizedPhone = normalizePhone(input.phone);
  if (input.pan) update.normalizedPan = normalizeIdentifier(input.pan);
  if (input.gstin) update.normalizedGstin = normalizeIdentifier(input.gstin);
  if (input.cin) update.normalizedCin = normalizeIdentifier(input.cin);

  await TenantCompanyModel.updateOne(
    { _id: oid(tenantCompanyId), operatorId: oid(operatorId(scope)) },
    { $set: update },
  );
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    action: "tenant.company_updated",
    message: "Tenant company updated",
  });
  return getTenant(scope, tenantCompanyId);
}

export async function archiveTenant(scope: Scope, tenantCompanyId: string, request: Request) {
  await assertTenantAccess(scope, tenantCompanyId);
  await TenantCompanyModel.updateOne(
    { _id: oid(tenantCompanyId), operatorId: oid(operatorId(scope)) },
    { $set: { archivedAt: new Date(), status: TenantCompanyStatus.Archived } },
  );
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    action: "tenant.company_archived",
    message: "Tenant company archived",
  });
}

function normalizedMember(input: MemberInput | MemberUpdate, actorUserId?: string) {
  const output: Record<string, unknown> = { ...input };
  if (input.email) output.normalizedEmail = normalizeEmail(input.email);
  if (input.phone) output.normalizedPhone = normalizePhone(input.phone);
  output.updatedByUserId = actorUserId ? oid(actorUserId) : undefined;
  return output;
}

export async function createMember(
  scope: Scope,
  tenantCompanyId: string,
  input: MemberInput,
  request: Request,
) {
  await assertTenantAccess(scope, tenantCompanyId);
  const existing = await TenantMemberModel.exists({
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(tenantCompanyId),
    $or: [
      { normalizedEmail: normalizeEmail(input.email) },
      { normalizedPhone: normalizePhone(input.phone) },
    ],
  });
  if (existing) throw ApiError.conflict("Possible duplicate tenant member detected");

  const member = await TenantMemberModel.create({
    ...normalizedMember(input, request.auth?.userId),
    createdByUserId: request.auth?.userId ? oid(request.auth.userId) : undefined,
    operatorId: oid(operatorId(scope)),
    tenantCompanyId: oid(tenantCompanyId),
  });
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    tenantMemberId: member._id.toString(),
    action: "tenant.member_created",
    message: "Tenant member added",
  });
  return serializeMember(member.toObject());
}

export async function updateMember(
  scope: Scope,
  tenantCompanyId: string,
  memberId: string,
  input: MemberUpdate,
  request: Request,
) {
  await assertTenantAccess(scope, tenantCompanyId);
  await TenantMemberModel.updateOne(
    {
      _id: oid(memberId),
      tenantCompanyId: oid(tenantCompanyId),
      operatorId: oid(operatorId(scope)),
    },
    { $set: normalizedMember(input, request.auth?.userId) },
  );
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    tenantMemberId: memberId,
    action: "tenant.member_updated",
    message: "Tenant member updated",
  });
  return getTenant(scope, tenantCompanyId);
}

export async function archiveMember(
  scope: Scope,
  tenantCompanyId: string,
  memberId: string,
  request: Request,
) {
  await updateMember(
    scope,
    tenantCompanyId,
    memberId,
    { accessStatus: TenantMemberAccessStatus.Archived, exitDate: new Date() },
    request,
  );
  await TenantMemberModel.updateOne({ _id: oid(memberId) }, { $set: { archivedAt: new Date() } });
}

export async function inviteCompanyContact(
  scope: Scope,
  tenantCompanyId: string,
  env: ApiEnv,
  request: Request,
) {
  const tenant = await assertTenantAccess(scope, tenantCompanyId);
  const token = await createInvitation(
    {
      email: tenant.authorizedContact.email,
      name: tenant.authorizedContact.name,
      operatorId: operatorId(scope),
      roleNames: [UserRole.TenantAdmin],
      tenantId: tenantCompanyId,
    },
    env,
    request,
  );
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    action: "tenant.company_contact_invited",
    message: "Company contact invited as tenant admin",
  });
  return { invitationToken: env.NODE_ENV === "production" ? undefined : token };
}

export async function inviteMember(
  scope: Scope,
  tenantCompanyId: string,
  memberId: string,
  env: ApiEnv,
  request: Request,
) {
  await assertTenantAccess(scope, tenantCompanyId);
  const member = await TenantMemberModel.findOne({
    _id: oid(memberId),
    tenantCompanyId: oid(tenantCompanyId),
    operatorId: oid(operatorId(scope)),
  }).lean();
  if (!member) throw ApiError.notFound("Tenant member not found");

  const token = await createInvitation(
    {
      email: member.email,
      name: member.fullName,
      operatorId: operatorId(scope),
      roleNames: [UserRole.TenantMember],
      tenantId: tenantCompanyId,
    },
    env,
    request,
  );
  await addActivity({
    scope,
    request,
    tenantCompanyId,
    tenantMemberId: memberId,
    action: "tenant.member_invited",
    message: "Tenant member invited",
  });
  return { invitationToken: env.NODE_ENV === "production" ? undefined : token };
}

export function previewTenantCsv(input: CsvPreview) {
  const rows = input.csv
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(",").map((cell) => cell.trim()));
  const header = rows.shift() ?? [];
  const required = ["legalName", "displayName", "email", "phone"];
  const missing = required.filter((column) => !header.includes(column));

  return {
    valid: missing.length === 0,
    errors: missing.map((column) => `Missing column: ${column}`),
    rows: rows.map((row, index) => {
      const record = Object.fromEntries(
        header.map((column, columnIndex) => [column, row[columnIndex] ?? ""]),
      );
      const errors = required
        .filter((column) => !record[column])
        .map((column) => `Row ${index + 1}: ${column} is required`);
      return { rowNumber: index + 1, record, valid: errors.length === 0, errors };
    }),
  };
}
