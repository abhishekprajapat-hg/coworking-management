# Phase 6 Commercial Workflow

Phase 6 adds quotations, temporary reservations, and conflict-safe cabin or seat allocation.

## Supported Rental Types

- `FULL_CABIN`
- `SELECTED_SEATS`
- `SHARED_CABIN`

## State Machines

Quotation:

- `DRAFT` -> `SENT`, `CANCELLED`
- `SENT` -> `ACCEPTED`, `REJECTED`, `EXPIRED`, `CANCELLED`
- `ACCEPTED` -> `CANCELLED`

Reservation:

- `PENDING` -> `ACTIVE`, `CANCELLED`, `EXPIRED`
- `ACTIVE` -> `CONVERTED`, `CANCELLED`, `EXPIRED`

Allocation:

- `SCHEDULED` -> `ACTIVE`, `CANCELLED`
- `ACTIVE` -> `ENDED`, `CANCELLED`

## Concurrency Approach

Inventory conflicts are controlled by `InventoryLock` records.

Each active reservation or allocation creates one lock per seat per calendar day. The collection has a unique partial index on:

```text
operatorId + seatId + lockDate + active
```

Only active locks participate in the unique constraint. This means simultaneous booking attempts race at MongoDB's unique index boundary. One request wins the insert; the other receives a conflict and its partially-created reservation or allocation is cancelled.

Full-cabin rentals lock every seat in the cabin, so selected-seat bookings conflict naturally. Selected-seat and shared-cabin rentals lock only selected seats.

Expired reservations are released opportunistically before availability search, reservation creation, and allocation creation.

## Commercial Snapshots

Quotation versions snapshot:

- rental type
- selected cabin/seats
- cabin and seat labels
- inventory prices at quotation time
- quotation items and totals

Reservations and allocations copy agreed commercial totals into `commercialSnapshot`. Later cabin price changes do not alter accepted commercial terms.

## Phase Boundary

Phase 6 does not implement invoicing, payments, metered usage, agreement generation, or tenant billing ledgers.
