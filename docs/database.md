# Database

## Phase 3 Inventory Collections

### locations

Important indexes:

- `{ operatorId: 1, code: 1 }` unique
- `{ operatorId: 1, status: 1, archivedAt: 1 }`

### floors

Important indexes:

- `{ operatorId: 1, locationId: 1, code: 1 }` unique
- `{ operatorId: 1, locationId: 1, status: 1, archivedAt: 1 }`

### cabins

Important indexes:

- `{ operatorId: 1, locationId: 1, floorId: 1, cabinNumber: 1 }` unique
- `{ operatorId: 1, locationId: 1, floorId: 1, status: 1, archivedAt: 1 }`

### seats

Important indexes:

- `{ operatorId: 1, cabinId: 1, label: 1 }` unique
- `{ operatorId: 1, cabinId: 1, status: 1, archivedAt: 1 }`

### amenities

Important indexes:

- `{ operatorId: 1, code: 1 }` unique

## Phase 4 Tenant Collections

### tenantcompanies

Important indexes:

- `{ operatorId: 1, normalizedEmail: 1 }`
- `{ operatorId: 1, normalizedPhone: 1 }`
- `{ operatorId: 1, normalizedPan: 1 }`
- `{ operatorId: 1, normalizedGstin: 1 }`
- `{ operatorId: 1, status: 1, archivedAt: 1 }`

### tenantmembers

Important indexes:

- `{ operatorId: 1, tenantCompanyId: 1, normalizedEmail: 1 }`
- `{ operatorId: 1, tenantCompanyId: 1, normalizedPhone: 1 }`
- `{ operatorId: 1, tenantCompanyId: 1, accessStatus: 1, archivedAt: 1 }`

### tenantactivities

Important indexes:

- `{ operatorId: 1, tenantCompanyId: 1, createdAt: -1 }`

## Phase 5 KYC Collections

### kycrequirements

- `{ operatorId: 1, code: 1 }` unique

### kycsubmissions

- `{ operatorId: 1, tenantCompanyId: 1 }` unique
- `{ operatorId: 1, state: 1, updatedAt: -1 }`

### documents

- `{ operatorId: 1, tenantCompanyId: 1, requirementId: 1 }`

### documentversions

- `{ operatorId: 1, documentId: 1, versionNumber: 1 }` unique

### kycnotifications

- operator and tenant company fields are indexed through required scoped references.

## Phase 6 Commercial Collections

### quotations

- `{ operatorId: 1, tenantCompanyId: 1, state: 1 }`

### quotationversions

- `{ operatorId: 1, quotationId: 1, versionNumber: 1 }` unique

### reservations

- `{ operatorId: 1, tenantCompanyId: 1, state: 1 }`
- `{ operatorId: 1, expiresAt: 1, state: 1 }`

### allocations

- `{ operatorId: 1, tenantCompanyId: 1, state: 1 }`
- `{ operatorId: 1, startDate: 1, endDate: 1 }`

### inventorylocks

- `{ operatorId: 1, seatId: 1, lockDate: 1, active: 1 }` unique where `active` is true
- `{ operatorId: 1, cabinId: 1, startDate: 1, endDate: 1, active: 1 }`
- `{ ownerKind: 1, ownerId: 1, active: 1 }`

`inventorylocks` is the conflict boundary for Phase 6. Full-cabin reservations and allocations lock every seat in the cabin. Selected-seat and shared-cabin records lock only selected seats.

## Phase 7 Agreement Collections

### agreements

- `{ operatorId: 1, tenantCompanyId: 1, state: 1 }`
- `{ operatorId: 1, endDate: 1, state: 1 }`

### agreementversions

- `{ operatorId: 1, agreementId: 1, versionNumber: 1 }` unique

Agreement versions hold immutable commercial and inventory snapshots copied from the accepted quotation and reservation/allocation context.

### agreementdocuments

- `{ operatorId: 1, agreementId: 1, createdAt: -1 }`
- `storageKey` unique

Signed agreement uploads are private objects. The database stores storage keys and checksums, but API responses do not expose storage paths.

### agreementchecklists

- `{ operatorId: 1, agreementId: 1, phase: 1, key: 1 }` unique

### agreementprerequisiteconfigs

- `{ operatorId: 1 }` unique

### agreementevents

- `{ operatorId: 1, agreementId: 1, createdAt: -1 }`

### rentescalations

- `{ operatorId: 1, agreementId: 1, effectiveDate: 1 }`

## Phase 8 Billing Collections

### invoices

- `{ operatorId: 1, tenantCompanyId: 1, state: 1 }`
- `{ operatorId: 1, agreementId: 1, billingPeriodStart: 1, billingPeriodEnd: 1 }` unique

Invoice items are embedded snapshots. Totals are stored as integer paise and calculated by the backend.

### creditnotes

- `creditNoteNumber` unique
- `{ operatorId: 1, tenantCompanyId: 1, createdAt: -1 }`

### payments

- `paymentNumber` unique
- `{ operatorId: 1, tenantCompanyId: 1, receivedAt: -1 }`

### paymentallocations

- `{ operatorId: 1, invoiceId: 1, createdAt: -1 }`

Payment allocations can point to either a payment or a credit note.

### securitydeposittransactions

- `{ operatorId: 1, agreementId: 1, createdAt: 1 }`

This collection is append-only. Current deposit balance is derived from ledger rows.

### billingschedules

- `{ operatorId: 1, agreementId: 1, active: 1 }`
- `{ operatorId: 1, nextRunAt: 1, active: 1 }`

### taxconfigurations

- `{ operatorId: 1 }` unique

### billingevents

- `{ operatorId: 1, tenantCompanyId: 1, createdAt: -1 }`

## Phase 9 Tenant Portal Collections

### tenantseatassignments

- `{ operatorId: 1, allocationId: 1, seatId: 1, unassignedAt: 1 }` unique for active assignments
- `{ operatorId: 1, tenantCompanyId: 1, tenantMemberId: 1 }`

### tenantportalrequests

- `{ operatorId: 1, tenantCompanyId: 1, createdAt: -1 }`

Used for payment references, additional space requests, and move-out requests.

### tenantnotificationpreferences

- `{ operatorId: 1, userId: 1 }` unique

## Phase 10 Notification Collections

### notificationtemplates

- `{ operatorId: 1, eventType: 1, channel: 1, locale: 1 }` unique

### notificationpreferences

- `{ operatorId: 1, tenantCompanyId: 1, eventType: 1, channel: 1 }` unique

### notificationdeliveries

- `idempotencyKey` unique
- `{ operatorId: 1, tenantCompanyId: 1, createdAt: -1 }`
- `{ status: 1, scheduledFor: 1 }`

### notificationattempts

- `{ deliveryId: 1, attemptNumber: 1 }` unique

### reminderschedules

- `{ operatorId: 1, eventType: 1, channel: 1, active: 1 }`

Delivery rows store status and sanitized failure metadata. Attempt rows preserve provider response
metadata without storing message contents or secrets.

## Phase 11 Operations Collections

### supporttickets

- `{ operatorId: 1, tenantCompanyId: 1, status: 1, createdAt: -1 }`
- `{ operatorId: 1, locationId: 1, status: 1 }`

### visitorrequests

- `{ operatorId: 1, locationId: 1, visitStartAt: 1 }`
- `{ operatorId: 1, tenantCompanyId: 1, visitStartAt: -1 }`

### meetingrooms

- `{ operatorId: 1, locationId: 1, code: 1 }` unique

### meetingroombookings

- `{ operatorId: 1, meetingRoomId: 1, startAt: 1, endAt: 1 }`
- `{ operatorId: 1, tenantCompanyId: 1, startAt: -1 }`

### announcements

- `{ operatorId: 1, audience: 1, visibleFrom: -1 }`

## Final Phase Reporting And Audit Indexes

### auditevents

- `{ operatorId: 1, createdAt: -1 }`
- `{ operatorId: 1, action: 1, createdAt: -1 }`
- `requestId`, `resourceType`, `resourceId` and `locationId` are indexed for search.

Frequent report queries reuse indexes on invoices, payments, agreements, inventory, KYC
submissions, support tickets and meeting-room bookings. Report endpoints cap `limit` at 100.
