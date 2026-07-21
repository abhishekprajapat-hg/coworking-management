# Security

## Authentication

- Passwords are hashed with Argon2id.
- Access tokens are short-lived JWTs.
- Refresh tokens are opaque, rotated on use, stored in secure HTTP-only cookies, and hashed with SHA-256 in MongoDB.
- Reuse of a previous refresh token revokes the session.
- Logout and password reset revoke active sessions.

## Session Security

`Session` records store only token hashes, status, expiry, IP address, user agent, and revocation metadata.

## Rate Limiting and Lockout

The login endpoint has IP rate limiting. User accounts also track failed login attempts and are temporarily locked after the configured threshold.

## CSRF

Refresh tokens are stored in SameSite strict HTTP-only cookies. Cookie-backed mutation endpoints are isolated under `/api/auth`; future browser cookie flows should add CSRF token checks where a non-authorization cookie becomes sufficient to perform state-changing actions.

## Audit Events

Security-sensitive actions create audit records:

- login success and failure
- locked-login attempts
- password reset requested and completed
- password changed
- invitation created and accepted
- session revoked

## Isolation Rule

Never accept `operatorId` from the browser as source of authority. Operator scope must come from authenticated memberships. Platform administrators are the only exception and must use a controlled administrative context.

## Document Security

KYC files are private objects. The API never exposes filesystem paths, object keys, or raw storage URLs. Downloads require authenticated scope checks and short-lived private tokens. Upload validation uses server-side file signature and MIME detection; client-provided MIME values are not trusted.

## Inventory Allocation Security

Commercial writes require authenticated operator scope and quotation, reservation, or allocation permissions. Tenant users remain restricted to their own tenant company. Branch managers remain restricted to assigned locations through the existing location scope.

Concurrent allocation safety is enforced with active `InventoryLock` rows and a unique MongoDB index. The API does not trust client-supplied availability claims.

## Agreement Lifecycle Security

Agreement activation is blocked unless the agreement is signed, dates are valid, configured KYC and deposit prerequisites pass, and the linked reservation or allocation still holds active inventory locks. Reservation-to-allocation conversion happens inside the agreement activation workflow.

Allocation release is allowed only through a valid agreement termination transition. Termination validates the notice period, ends the allocation, and releases active allocation locks.

Tenant agreement views are read-only and tenant-scoped. Operator users remain permission-gated and scoped through authenticated membership and assigned locations.

## Billing Security

Billing APIs never accept `operatorId` from browser payloads. Operator, tenant company, and location scope are resolved from authentication and agreement context.

The browser cannot set invoice totals, GST totals, paid amount, amount due, payment status, or deposit balance. Finalized invoice corrections use credit notes instead of silent edits.

Every financial write creates a billing audit event. Payment allocation is capped by both available payment amount and invoice due amount.

## Tenant Portal Security

Tenant portal APIs require authenticated tenant scope. The server derives `tenantCompanyId` from membership and rejects cross-tenant access.

Tenant members receive read-only portal access. Tenant admins can perform scoped tenant actions through `tenant-portal:write`.

Tenant users cannot change rent, allocation records, invoice totals, payment status, KYC approval, or agreement terms. Payment references and space/move-out requests are submitted as portal requests for operator review.

Seat assignment is allowed only for seats inside the company's active allocation. Sensitive portal writes create security audit events and tenant activity entries.

## Notification Security

Notification APIs never accept `operatorId` from browser payloads. Admin delivery logs are
permission-gated and operator-scoped. Tenant notification reads require authenticated tenant scope
and cannot select another tenant company from the browser.

Template rendering escapes variable values before storing rendered subjects and bodies. Provider
failures are sanitized before persistence, and development providers record only metadata that a
message was logged locally rather than sent externally.

## Operations Security

Operational APIs derive operator, tenant and location authority from authenticated membership.
Tenant users can only see their own tickets, visitors and bookings. Ticket internal notes are
staff-only. Reception and branch-manager users remain limited to assigned locations. Visitor lists
mask contact details for staff views and tenant views do not expose reception notes or pass codes.

## Final Security Review

- Horizontal authorization is enforced with operator, tenant and location scope.
- Vertical authorization is enforced with permission middleware.
- Uploads use private storage and server-side validation.
- Document download routes use signed private tokens.
- Auth routes include login attempt lockout and refresh-token rotation.
- Cookies are HTTP-only for refresh tokens and CORS is configured from environment.
- Financial writes use backend totals and idempotent recurring invoice generation.
- Reports enforce pagination caps to avoid unbounded queries.
- Audit metadata redacts passwords, tokens, secrets and complete PAN/GSTIN-like values.
