import type { Request } from "express";
import { Types } from "mongoose";
import { AuditEventModel } from "./security.models.js";

type AuditInput = {
  request?: Request;
  action: string;
  actorUserId?: string;
  targetUserId?: string;
  operatorId?: string;
  locationId?: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
};

function toObjectId(value?: string) {
  return value && Types.ObjectId.isValid(value) ? new Types.ObjectId(value) : undefined;
}

export async function recordAuditEvent({
  request,
  action,
  actorUserId,
  targetUserId,
  operatorId,
  locationId,
  resourceType,
  resourceId,
  metadata = {},
  before,
  after,
}: AuditInput): Promise<void> {
  await AuditEventModel.create({
    action,
    actorUserId: toObjectId(actorUserId),
    targetUserId: toObjectId(targetUserId),
    operatorId: toObjectId(operatorId),
    locationId: toObjectId(locationId),
    resourceType,
    resourceId,
    requestId: request?.id,
    metadata: sanitizeAuditMetadata(metadata),
    before: before ? sanitizeAuditMetadata(before) : undefined,
    after: after ? sanitizeAuditMetadata(after) : undefined,
    ipAddress: request?.ip,
    userAgent: request?.get("user-agent"),
  });
}

function redactValue(key: string, value: unknown): unknown {
  const lower = key.toLowerCase();
  if (
    lower.includes("password") ||
    lower.includes("token") ||
    lower.includes("secret") ||
    lower.includes("signature") ||
    lower.includes("documentcontent")
  ) {
    return "[redacted]";
  }
  if (typeof value === "string") {
    if (/^[A-Z]{5}\d{4}[A-Z]$/i.test(value)) return `${value.slice(0, 2)}******${value.slice(-2)}`;
    if (/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(value)) {
      return `${value.slice(0, 4)}********${value.slice(-3)}`;
    }
  }
  return value;
}

export function sanitizeAuditMetadata(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => {
      if (Array.isArray(value)) {
        return [
          key,
          value.map((entry) =>
            entry && typeof entry === "object"
              ? sanitizeAuditMetadata(entry as Record<string, unknown>)
              : redactValue(key, entry),
          ),
        ];
      }
      if (value && typeof value === "object") {
        return [key, sanitizeAuditMetadata(value as Record<string, unknown>)];
      }
      return [key, redactValue(key, value)];
    }),
  );
}
