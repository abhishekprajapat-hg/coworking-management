# Phase 8 Billing

Phase 8 adds production-grade billing foundations for Indian Rupees. Every monetary value is stored as integer paise.

## Scope

- invoices and invoice items
- credit notes
- manual/offline payments
- payment allocation across invoices
- security deposit append-only ledger
- billing schedules
- tax configuration
- invoice and receipt PDF payloads
- tenant account statements
- manual payment-provider adapter extension point

## Invoice Rules

Invoice states are `DRAFT`, `ISSUED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, and `VOID`.

All invoice totals are calculated on the backend. Browser payloads may request billing periods, place of supply, and charge inputs, but cannot set invoice totals, tax totals, paid amount, or amount due.

Issued invoices are immutable for commercial corrections. Use credit notes to adjust issued invoices.

Duplicate invoices are blocked for the same operator, agreement, billing period start, and billing period end. The service performs an idempotency precheck and the database keeps a unique index as a backstop.

## GST

Tax configuration is operator-scoped and includes supply state, GSTIN, CGST, SGST, IGST, numbering prefixes, due days, and late fee defaults.

- Intra-state invoices apply CGST and SGST.
- Inter-state invoices apply IGST.
- All GST math rounds to integer paise.

## Billing Schedules

Schedules support monthly, quarterly, and custom month intervals. Billing mode can be `ADVANCE` or `POSTPAID`.

Recurring generation is idempotent. A rerun for the same agreement and period returns no duplicate invoice.

## Payments And Credit Notes

Payments can be recorded manually for cash, bank transfer, UPI, cheque, card, or future provider payments.

Payment allocations cannot exceed either the available unallocated payment amount or the invoice due amount.

Credit notes are issued against non-draft invoices and can apply immediately to reduce the amount due without mutating the issued invoice total.

## Security Deposits

Security deposits use an append-only ledger:

- `REQUESTED`
- `RECEIVED`
- `DEDUCTED`
- `REFUND_INITIATED`
- `REFUNDED`

Current deposit balance is derived from ledger entries. `RECEIVED` increases balance. `DEDUCTED` and `REFUNDED` reduce balance. `REQUESTED` and `REFUND_INITIATED` preserve the audit trail without changing actual held balance.

## Audit

Every financial action writes a billing audit event:

- tax configuration updates
- invoice creation and issue
- recurring run completion
- payment recording
- payment allocation
- credit note issue
- security deposit ledger entry

## Phase Boundary

Phase 8 does not add Razorpay production integration, automated bank reconciliation, accounting exports, or Playwright E2E hardening.
