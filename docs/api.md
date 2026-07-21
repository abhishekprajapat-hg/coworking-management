# API

All responses use the shared envelope:

```json
{
  "data": {},
  "error": null
}
```

## Health

- `GET /health`
- `GET /ready`
- `GET /api/health`
- `GET /api/ready`

## Authentication

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `POST /api/auth/change-password`
- `POST /api/auth/invitations/activate`
- `GET /api/auth/sessions`
- `POST /api/auth/sessions/:sessionId/revoke`

## Administration

- `POST /api/admin/invitations`
- `GET /api/admin/security`

## Scope Probe For Tests

- `GET /api/operators/:operatorId/locations/:locationId/probe`

The probe exists to verify middleware-level operator and location isolation. It is not a business module.

## Inventory

- `GET /api/inventory/locations`
- `POST /api/inventory/locations`
- `POST /api/inventory/locations/:locationId/archive`
- `GET /api/inventory/floors`
- `POST /api/inventory/floors`
- `GET /api/inventory/amenities`
- `POST /api/inventory/amenities`
- `GET /api/inventory/cabins`
- `GET /api/inventory/cabins/available`
- `POST /api/inventory/cabins`
- `GET /api/inventory/cabins/:cabinId`
- `PATCH /api/inventory/cabins/:cabinId`
- `POST /api/inventory/cabins/:cabinId/archive`

Inventory endpoints require authenticated membership scope and `inventory:*` permissions.

## Tenants

- `GET /api/tenants`
- `POST /api/tenants`
- `POST /api/tenants/csv-preview`
- `GET /api/tenants/:tenantCompanyId`
- `PATCH /api/tenants/:tenantCompanyId`
- `POST /api/tenants/:tenantCompanyId/archive`
- `POST /api/tenants/:tenantCompanyId/invite-contact`
- `POST /api/tenants/:tenantCompanyId/members`
- `PATCH /api/tenants/:tenantCompanyId/members/:memberId`
- `POST /api/tenants/:tenantCompanyId/members/:memberId/archive`
- `POST /api/tenants/:tenantCompanyId/members/:memberId/invite`

Tenant APIs return masked PAN, GSTIN, and CIN values. Raw sensitive identifiers are not exposed.

## KYC And Documents

- `GET /api/kyc/requirements`
- `POST /api/kyc/requirements`
- `GET /api/kyc/review-queue`
- `GET /api/tenants/:tenantCompanyId/kyc`
- `POST /api/tenants/:tenantCompanyId/kyc/upload`
- `POST /api/tenants/:tenantCompanyId/kyc/transition`
- `POST /api/tenants/:tenantCompanyId/documents/:documentId/download-token`
- `GET /api/documents/download/:token`

Document APIs return private document metadata and short-lived download tokens only.

## Commercial

- `GET /api/commercial/availability`
- `GET /api/commercial/quotations`
- `POST /api/commercial/quotations`
- `GET /api/commercial/quotations/:quotationId`
- `POST /api/commercial/quotations/:quotationId/transition`
- `GET /api/commercial/quotations/:quotationId/pdf`
- `GET /api/commercial/reservations`
- `POST /api/commercial/reservations`
- `POST /api/commercial/reservations/:reservationId/transition`
- `POST /api/commercial/reservations/:reservationId/convert`
- `GET /api/commercial/allocations`
- `POST /api/commercial/allocations`
- `POST /api/commercial/allocations/:allocationId/transition`

Commercial endpoints are authenticated, operator-scoped, permission-gated, and never accept `operatorId` from browser payloads. Reservation conversion is idempotent.

## Agreements

- `GET /api/agreements`
- `POST /api/agreements`
- `POST /api/agreements/prerequisites`
- `GET /api/agreements/:agreementId`
- `POST /api/agreements/:agreementId/transition`
- `POST /api/agreements/:agreementId/signed-document`
- `POST /api/agreements/:agreementId/activate`
- `POST /api/agreements/:agreementId/move-in-checklist`
- `POST /api/agreements/:agreementId/move-out-checklist`
- `POST /api/agreements/:agreementId/renew`
- `POST /api/agreements/:agreementId/terminate`

Agreement endpoints are authenticated, operator-scoped, and permission-gated. Agreements are created from accepted quotations only. API responses expose immutable agreement/version snapshots, checklist status, signed-document metadata, and timeline events, but never raw storage keys or filesystem paths.

## Billing

- `GET /api/billing/invoices`
- `POST /api/billing/invoices`
- `POST /api/billing/invoices/:invoiceId/issue`
- `GET /api/billing/invoices/:invoiceId/pdf`
- `POST /api/billing/payments`
- `POST /api/billing/payment-allocations`
- `GET /api/billing/payments/:paymentId/receipt`
- `POST /api/billing/credit-notes`
- `POST /api/billing/security-deposits`
- `GET /api/billing/security-deposits/:agreementId/balance`
- `POST /api/billing/schedules`
- `POST /api/billing/recurring/run`
- `POST /api/billing/tax-configuration`
- `GET /api/billing/statements?tenantCompanyId=:tenantCompanyId`

Billing endpoints are authenticated, operator-scoped, tenant-scoped where applicable, and permission-gated. Monetary request values use integer paise. Invoice totals, GST, payment status, and amount due are calculated by the backend.

## Tenant Portal

- `GET /api/tenant-portal/dashboard`
- `GET /api/tenant-portal/notification-preferences`
- `PATCH /api/tenant-portal/notification-preferences`
- `PATCH /api/tenant-portal/company`
- `POST /api/tenant-portal/members`
- `PATCH /api/tenant-portal/members/:memberId`
- `POST /api/tenant-portal/seat-assignments`
- `POST /api/tenant-portal/payment-references`
- `POST /api/tenant-portal/requests/additional-space`
- `POST /api/tenant-portal/requests/move-out`

Tenant portal endpoints derive tenant company access from authenticated membership. Write endpoints require `tenant-portal:write`.

## Notifications

- `GET /api/notifications/admin/log`
- `GET /api/notifications/templates`
- `POST /api/notifications/templates`
- `POST /api/notifications/preferences`
- `POST /api/notifications/reminder-schedules`
- `POST /api/notifications/reminders/preview`
- `POST /api/notifications/test-send`
- `POST /api/notifications/reminders/run-due`
- `POST /api/notifications/:deliveryId/retry`
- `GET /api/notifications/in-app`
- `POST /api/notifications/:deliveryId/read`

Notification endpoints are authenticated and operator-scoped. Tenant in-app reads are constrained by
authenticated tenant membership. Admin routes require notification permissions.

## Operations

- `GET /api/operations/tickets`
- `POST /api/operations/tickets`
- `POST /api/operations/tickets/:ticketId/status`
- `POST /api/operations/tickets/:ticketId/assign`
- `POST /api/operations/tickets/:ticketId/comments`
- `POST /api/operations/tickets/:ticketId/internal-notes`
- `GET /api/operations/visitors`
- `POST /api/operations/visitors`
- `POST /api/operations/visitors/:visitorId/status`
- `POST /api/operations/visitors/:visitorId/check-in`
- `POST /api/operations/visitors/:visitorId/check-out`
- `GET /api/operations/meeting-rooms`
- `POST /api/operations/meeting-rooms`
- `GET /api/operations/meeting-bookings`
- `POST /api/operations/meeting-bookings`
- `POST /api/operations/meeting-bookings/:bookingId/status`
- `GET /api/operations/announcements`
- `POST /api/operations/announcements`

Tenant responses do not expose support-ticket internal notes. Visitor responses avoid excessive
contact and pass-code exposure.

## Reports And Audit

- `GET /api/reports`
- `GET /api/reports.csv`
- `GET /api/audit-events`

Reports support `report`, `from`, `to`, `locationId`, `tenantCompanyId`, `page`, `limit`, `sort`
and `direction` query parameters. `limit` is capped at 100. Audit search supports action,
resource, request ID and date filters.
