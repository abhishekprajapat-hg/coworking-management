# Architecture

## Goals

The platform is designed for multiple coworking operators. Future operator-owned records must include `operatorId`, and API responses must avoid leaking Mongoose documents directly.

## Monorepo Layout

```text
apps/
  api/    Express API
  web/    React + Vite application
packages/
  shared/ Shared API response, error, and operator contracts
  ui/     Reusable React UI primitives
  config/ Shared TypeScript, ESLint, and Prettier configuration
docs/     Project documentation
```

## API Layers

The API is organized for future modules:

- routes: HTTP route declarations
- controllers: request and response handling
- services: application use cases
- repositories/models: persistence and Mongoose models
- validation: Zod schemas for request validation

The current Phase 1 modules are health/readiness and a development seed extension point.

Phase 2 adds the `security` module for authentication, sessions, RBAC, invitations, password
recovery, audit events, and scope enforcement.

Phase 3 adds the `inventory` module for locations, buildings, floors/zones, amenities, cabins,
seats, availability foundations, and soft archive rules.

Phase 4 adds tenant companies and tenant members. Phase 5 adds KYC and private document
management. Phase 6 adds the `commercial` module for quotations, reservations, allocations, and
inventory locks. Phase 7 adds the `agreements` module for accepted-quotation agreement creation,
manual signature workflow, activation prerequisites, move-in and move-out checklists, renewal,
termination, rent escalation scheduling, and agreement audit timelines.
Phase 8 adds the `billing` module for INR invoices, GST, payments, credit notes, security deposit
ledger, recurring schedules, account statements, PDFs, and billing audit events.
Phase 9 adds the `portal` module for tenant-facing dashboard aggregation, member management,
seat assignment within active allocation, tenant requests, notification preferences, and tenant
portal audit events.

## API Contract

All API responses use a stable envelope:

```ts
type ApiResponse<T> =
  | { data: T; error: null; meta?: Record<string, unknown> }
  | { data: null; error: { code: string; message: string; details?: Record<string, unknown> } };
```

## Readiness

`GET /health` returns process health.

`GET /ready` returns dependency readiness and responds with `503` when MongoDB is disconnected.

## Frontend Foundation

The web app includes:

- responsive application shell
- sidebar navigation
- top navigation
- breadcrumb area
- page heading
- loading, error, and empty states
- TanStack Query provider
- typed API client
- placeholder routes for planned modules

## Security Foundation

The API applies:

- `helmet` security headers
- configured CORS
- JSON request body size limit
- request IDs
- structured HTTP logging
- centralized error handling

## Phase 2 Isolation Model

The browser is never trusted as the authority for `operatorId`. Normal users are scoped from their
authenticated `OperatorMembership`. Platform administrators may select an operator only through the
controlled `x-admin-operator-id` administrative context.

Every future operator-owned repository query must receive operator and location scope from
`request.scope`, never from untrusted request bodies.

## Phase 6 Inventory Locks

Commercial allocation uses an explicit `InventoryLock` collection. Active locks are unique per
operator, seat, and calendar day. This design lets MongoDB reject concurrent overlapping booking
attempts atomically while preserving a clear audit trail for reservations and allocations.

## Phase 7 Agreement Lifecycle

Agreements are created from accepted quotations and preserve immutable commercial and inventory
snapshots in `AgreementVersion`. Activation is the controlled business transition that verifies
signature, KYC, deposit, date, and inventory prerequisites before converting reservations into
allocations. Termination is the controlled release path for allocation locks.

## Phase 8 Billing Lifecycle

Billing is agreement-backed. The backend derives rent, proration, GST, totals, payment status, and
deposit balance. Issued invoices are not silently edited; credit notes provide the adjustment path.
Recurring invoice generation is idempotent by checking agreement and billing period before insert
and by retaining a unique database index.

## Phase 9 Tenant Portal

The tenant portal is scoped from authenticated membership. It aggregates existing company,
allocation, KYC, agreement, invoice, payment, and deposit data without accepting tenant IDs from
the browser. Tenant admin actions are request-based or scoped updates; tenant users cannot mutate
rent, allocation authority, invoices, payment status, KYC approval, or agreement terms.

## Phase 10 Notifications Lifecycle

Notifications are operator-scoped and idempotent. The API writes a delivery row with a unique
idempotency key before queueing work in Redis/BullMQ. Worker retries update the same delivery and
append attempt history, so retries cannot create duplicate reminders. Templates use escaped
`{{variable}}` rendering, tenant preferences can skip delivery with an audit trail, and provider
failures are sanitized before storage.

## Phase 11 Operations Lifecycle

Operational tools are grouped in the `operations` module. Support tickets, visitor requests,
meeting rooms, bookings and announcements are all operator-scoped. Tenant views are derived from
membership tenant scope, staff views are permission-gated, and branch/reception users are constrained
to assigned locations. Meeting-room conflict checks reject overlapping requested or approved
bookings before insert.

## Final Reporting And Governance

The `governance` module exposes backend-aggregated reports and append-only audit search. Reports are
computed from source collections with operator and location scope applied before aggregation, support
bounded pagination, sorting and CSV export, and avoid accepting operator authority from the browser.
Audit events store actor, action, resource, request ID, safe metadata, and optional before/after
snapshots with sensitive values redacted. API request bodies are size-limited, shutdown drains HTTP
connections and MongoDB cleanly, and production deployment artifacts are documented separately.
