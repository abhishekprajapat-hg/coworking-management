# Business Rules

- Operator scope is derived from authenticated membership, never from browser payloads.
- Tenant scope is derived from authenticated membership for tenant users.
- Prices and financial totals are stored as integer paise.
- Issued invoices are adjusted through credit notes, not silent mutation.
- Security deposits use an append-only ledger.
- Inventory allocation uses locks to prevent overlapping cabin or seat allocation.
- KYC documents and agreement uploads are private.
- Tenant users cannot see support-ticket internal notes.
- Visitor data is minimized in tenant and reception views.
- Meeting-room bookings reject overlapping requested or approved bookings.
- Reports are bounded by pagination and respect role/location scope.
