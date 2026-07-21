# Operational Tools

Phase 11 adds operational workflows for support, visitors, meeting rooms and announcements.

## Support Tickets

Tickets are operator-scoped and may be tenant and location scoped. Statuses are:

- `OPEN`
- `ASSIGNED`
- `IN_PROGRESS`
- `WAITING_FOR_TENANT`
- `RESOLVED`
- `CLOSED`
- `REOPENED`

Tickets store SLA timestamps, staff assignment, tenant comments, attachments, internal notes,
resolution summary and reopen timestamps. Tenant responses never include `internalNotes`.

## Visitor Management

Visitor requests store the host, visit time, limited visitor contact details, purpose, approval
status, check-in/check-out timestamps, reception notes and an optional pass-code foundation. Tenant
views are scoped to their own company and do not expose reception notes or pass codes. Staff daily
lists mask visitor contact details.

## Meeting Rooms

Meeting rooms are location-scoped inventory with capacity, amenities, hourly pricing and approval
configuration. Bookings validate capacity and reject overlapping requested or approved bookings.
Billable bookings snapshot a backend-calculated charge in integer paise.

## Announcements

Announcements can be operator-wide, location-specific or tenant-specific. Visibility is controlled
with `visibleFrom`, optional `visibleUntil` and `published`.

## Interfaces

- Admin: `/operations`
- Reception: `/reception`
- Tenant: `/tenant/operations`

All APIs derive operator and tenant scope from authenticated membership. Branch managers and
reception users remain constrained to assigned locations.
