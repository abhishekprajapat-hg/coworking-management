# Tenant Management

Phase 4 adds TenantCompany and TenantMember management.

## TenantCompany

Tenant companies include legal and display names, company type, contacts, PAN, GSTIN, CIN, registered and billing addresses, industry, status, notes, preferred communication method, operator ownership, and created/updated audit ownership.

Sensitive identifiers are masked in API responses and UI. Raw PAN, GSTIN, and CIN are not returned through the tenant APIs.

## TenantMember

Tenant members include full name, email, phone, employee identifier, designation, emergency contact, access status, join and exit dates, tenant company reference, and optional user account reference.

## Statuses

- LEAD
- ONBOARDING
- ACTIVE
- SUSPENDED
- MOVE_OUT_REQUESTED
- MOVED_OUT
- ARCHIVED

## Rules

- Tenant records are operator-scoped.
- Tenant users are additionally tenant-scoped and cannot access another tenant company.
- Duplicate detection uses normalized GSTIN, PAN, email, and phone.
- Members are duplicate-checked within the tenant company by normalized email and phone.
- CSV import is preview-only in Phase 4; invalid rows are reported and not silently imported.
- Cabin allocation and agreements are intentionally not implemented in Phase 4.
