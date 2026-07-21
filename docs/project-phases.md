# Project Phases

## Phase 1: Foundation

Status: implemented in this repository.

Scope:

- TypeScript monorepo
- API and web app scaffolds
- shared contracts and configuration
- environment validation
- MongoDB connection handling
- health/readiness endpoints
- development seed framework
- accessible application shell
- documentation
- unit tests for foundation behavior

Explicitly out of scope:

- authentication
- authorization
- real tenant workflows
- cabin inventory workflows
- billing workflows
- production dashboards
- Playwright E2E coverage

## Phase 2: Authentication and Operator Context

Status: implemented.

- user accounts
- login/session flow
- operator membership
- authenticated route protection
- operator-scoped request context
- configurable RBAC
- invitations
- password reset/change
- session revocation
- audit events
- frontend auth shell

## Phase 3: Locations and Cabin Inventory

Status: implemented.

- locations
- floors/zones
- cabins/seats
- availability foundations
- amenities
- branch-manager location restrictions
- soft archive rules
- integer paise pricing

## Phase 4: Tenant Companies and Members

Status: implemented.

- tenant profiles
- tenant members
- tenant contact invitations
- employee invitations
- CSV validation preview
- tenant audit timelines

Not implemented in Phase 4:

- agreements
- occupancy lifecycle
- cabin allocation

## Phase 5: KYC and Documents

Status: implemented.

- configurable KYC requirements
- private document storage abstraction
- upload validation
- malware scanner interface
- version history
- review queue and transitions
- tenant checklist and admin review UI
- document audit logs

## Phase 6: Quotations, Reservations and Allocation

Status: implemented.

- quotation builder and version snapshots
- quotation PDF generation
- temporary reservations
- full-cabin, selected-seat and shared-cabin allocation
- future activation dates
- conflict-safe inventory locks
- explicit state transitions
- idempotent reservation conversion
- availability search and admin commercial workspace

Not implemented in Phase 6:

- invoicing
- payment collection
- billing ledgers
- agreement execution

## Phase 7: Agreements, Onboarding and Move-Out

Status: implemented.

- agreement creation from accepted quotations
- immutable agreement versions and commercial snapshots
- manual signed-document workflow
- signature-provider abstraction
- configurable KYC and deposit prerequisites
- agreement activation and reservation-to-allocation conversion
- tenant activation
- move-in and move-out checklists
- renewal with history preservation
- rent escalation scheduling
- termination with notice-period validation
- allocation lock release only through valid termination
- admin agreement pages and tenant read-only agreement views

Not implemented in Phase 7:

- invoicing
- payment collection
- billing ledgers
- production signature-provider integrations

## Phase 8: Billing

Status: implemented.

- invoices
- payments
- invoice items
- GST tax configuration
- CGST/SGST and IGST calculation
- proration
- discounts and additional charges
- credit notes
- payment allocation
- security deposit append-only ledger
- recurring billing schedules
- invoice and receipt PDF payloads
- tenant account statements
- billing audit events

Not implemented in Phase 8:

- Razorpay production integration
- automated reconciliation
- accounting exports

## Phase 9: Tenant Portal

Status: implemented.

- tenant dashboard
- my space
- members
- KYC and documents entry points
- agreements
- invoices
- payments and receipts
- security deposit
- company profile
- notification preferences
- tenant admin versus tenant member authorization
- tenant isolation tests
- Playwright tenant portal journeys

## Phase 10: Notifications, Reminders and Background Jobs

Status: implemented.

- Redis and BullMQ notification queue foundation
- in-app, email, WhatsApp and SMS provider interfaces
- development logging provider
- operator-scoped notification templates
- tenant notification preferences
- reminder schedules and preview
- delivery status, attempt history and dead-letter handling
- idempotency keys for duplicate prevention
- admin notification log and manual retry
- tenant in-app notification center
- timezone-aware reminder calculations

Not implemented in Phase 10:

- production email, WhatsApp or SMS provider credentials
- Phase 11 analytics or hardening work

## Phase 11: Operational Tools

Status: implemented.

- support and maintenance tickets
- ticket status workflow, SLA timestamps, assignment, comments, internal notes and reopen flow
- visitor requests, approval status, check-in/check-out and reception notes
- meeting-room inventory, availability checks, bookings, conflicts and billable charge snapshots
- operator-wide, location-specific and tenant-specific announcements
- admin, reception and tenant operations interfaces
- tenant-safe visibility for support notes and visitor data

Not implemented in Phase 11:

- Phase 12 analytics, automations or external visitor pass integrations

## Final Phase: Reporting, Auditing, Hardening and Verification

Status: implemented with environment blockers noted during verification.

- inventory, financial, agreement, KYC, operations and utilization reports
- date, location, pagination, sort and CSV export support
- scoped audit event search
- sanitized audit metadata with request/correlation IDs
- request size limits
- graceful API shutdown
- production Docker Compose setup
- CI workflow
- deployment, backup/restore, testing, business-rule and production checklist documentation
- final Playwright smoke journeys across major admin, tenant and reception surfaces
