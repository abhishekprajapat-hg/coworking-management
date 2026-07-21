# Phase 7 Agreements

Phase 7 adds agreement lifecycle management after quotation acceptance.

## States

- `DRAFT`
- `SENT_FOR_SIGNATURE`
- `SIGNED`
- `ACTIVE`
- `EXPIRING`
- `EXPIRED`
- `TERMINATED`
- `RENEWED`

## Creation

Agreements are created only from an accepted quotation. The first agreement version snapshots:

- tenant company
- location, cabin and seat IDs
- cabin number and seat labels
- quotation items
- agreed rent and security deposit
- billing frequency
- lock-in and notice terms
- included services
- rent escalation clause
- terms and notes

Later quotation or inventory price changes do not mutate agreement versions.

## Signature Workflow

The API defines a `SignatureProvider` interface. Development uses the manual provider:

- send agreement for signature
- upload signed PDF
- mark agreement as signed

Uploaded signed documents use private storage. API responses do not expose object keys or filesystem paths.

## Activation Prerequisites

Prerequisites are configurable per operator:

- KYC approval required
- deposit required
- deposit minimum
- move-in checklist labels
- move-out checklist labels

Activation is blocked when:

- required KYC is incomplete
- the agreement is unsigned
- the reservation/allocation no longer holds inventory
- required deposit is unpaid
- dates are invalid

Activation converts a reservation to an allocation when needed, marks the tenant company active, schedules rent escalation, and writes agreement timeline events.

## Renewal And Termination

Renewal creates a new agreement while preserving history through `renewedFromAgreementId` and `renewedToAgreementId`.

Termination validates the notice period, marks the agreement terminated, ends the allocation, and releases inventory locks through the agreement termination transition.

## Phase Boundary

Phase 7 does not implement invoices, payment collection, accounting ledgers, digital-signature vendor integrations, or Phase 8 E2E hardening.
