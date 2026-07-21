# Phase 9 Tenant Portal

Phase 9 adds a tenant-facing portal for `TENANT_ADMIN` and `TENANT_MEMBER`.

## Pages

- Dashboard
- My Space
- Members
- KYC
- Agreements
- Invoices
- Payments and receipts
- Security deposit
- Documents
- Profile
- Notification preferences

## Dashboard Data

The dashboard uses real API data derived from the authenticated tenant company:

- company details
- current location
- active agreement
- active allocation, cabin, and seat labels
- members and seat assignments
- current rent
- outstanding balance
- next due date
- latest invoice
- security deposit balance
- KYC state and progress
- agreement expiry
- recent payments
- support summary placeholder
- announcements placeholder
- quick actions

## Permissions

`TENANT_ADMIN` receives `tenant-portal:write`. `TENANT_MEMBER` receives `tenant-portal:read`.

Tenant admins can manage members, assign members to allocated seats, update permitted company fields, submit payment references, request additional space, request move-out, and update notification preferences.

Tenant members can read their scoped portal, invoices, payments, KYC status, agreements, and documents, but cannot perform tenant admin actions.

## Safety Rules

Tenant portal APIs never accept tenant company identity as authority. Tenant scope comes from the authenticated membership.

Tenant users cannot change rent, allocations, invoice totals, payment status, KYC approval, or agreement terms.

Seat assignment is validated against the company active allocation. A seat outside the allocation is rejected.

Sensitive tenant portal changes create audit events and tenant activity timeline entries.

## E2E

Playwright covers tenant admin primary actions and tenant member read-only behavior on desktop and mobile viewports.
