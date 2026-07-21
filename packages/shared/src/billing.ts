export const InvoiceState = {
  Draft: "DRAFT",
  Issued: "ISSUED",
  PartiallyPaid: "PARTIALLY_PAID",
  Paid: "PAID",
  Overdue: "OVERDUE",
  Void: "VOID",
} as const;

export type InvoiceState = (typeof InvoiceState)[keyof typeof InvoiceState];

export const BillingScheduleFrequency = {
  Monthly: "MONTHLY",
  Quarterly: "QUARTERLY",
  Custom: "CUSTOM",
} as const;

export type BillingScheduleFrequency =
  (typeof BillingScheduleFrequency)[keyof typeof BillingScheduleFrequency];

export const BillingMode = {
  Advance: "ADVANCE",
  Postpaid: "POSTPAID",
} as const;

export type BillingMode = (typeof BillingMode)[keyof typeof BillingMode];

export const InvoiceItemType = {
  Rent: "RENT",
  Maintenance: "MAINTENANCE",
  Utility: "UTILITY",
  OptionalService: "OPTIONAL_SERVICE",
  SetupFee: "SETUP_FEE",
  Discount: "DISCOUNT",
  LateCharge: "LATE_CHARGE",
} as const;

export type InvoiceItemType = (typeof InvoiceItemType)[keyof typeof InvoiceItemType];

export const PaymentStatus = {
  Recorded: "RECORDED",
  PartiallyAllocated: "PARTIALLY_ALLOCATED",
  Allocated: "ALLOCATED",
  Refunded: "REFUNDED",
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentMethod = {
  Cash: "CASH",
  BankTransfer: "BANK_TRANSFER",
  Upi: "UPI",
  Cheque: "CHEQUE",
  Card: "CARD",
  Provider: "PROVIDER",
} as const;

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const CreditNoteState = {
  Issued: "ISSUED",
  Void: "VOID",
} as const;

export type CreditNoteState = (typeof CreditNoteState)[keyof typeof CreditNoteState];

export const SecurityDepositTransactionType = {
  Requested: "REQUESTED",
  Received: "RECEIVED",
  Deducted: "DEDUCTED",
  RefundInitiated: "REFUND_INITIATED",
  Refunded: "REFUNDED",
} as const;

export type SecurityDepositTransactionType =
  (typeof SecurityDepositTransactionType)[keyof typeof SecurityDepositTransactionType];
