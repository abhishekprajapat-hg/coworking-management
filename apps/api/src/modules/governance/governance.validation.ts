import { z } from "zod";

export const reportQuerySchema = z.object({
  report: z.enum([
    "location-occupancy",
    "cabin-occupancy",
    "seat-occupancy",
    "available-inventory",
    "monthly-revenue",
    "invoice-collection",
    "outstanding-balances",
    "aging-buckets",
    "tenant-ledger",
    "security-deposits",
    "agreements-expiring",
    "pending-kyc",
    "move-ins-move-outs",
    "ticket-sla-performance",
    "meeting-room-utilization",
  ]),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  locationId: z.string().optional(),
  tenantCompanyId: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
  sort: z.string().default("name"),
  direction: z.enum(["asc", "desc"]).default("asc"),
});

export const auditQuerySchema = z.object({
  action: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  requestId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
});
