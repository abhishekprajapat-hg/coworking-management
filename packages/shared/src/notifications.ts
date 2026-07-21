export const NotificationEventType = {
  InvoiceIssued: "INVOICE_ISSUED",
  RentDueSoon: "RENT_DUE_SOON",
  RentDueToday: "RENT_DUE_TODAY",
  RentOverdue: "RENT_OVERDUE",
  PaymentReceived: "PAYMENT_RECEIVED",
  PaymentFailed: "PAYMENT_FAILED",
  KycSubmitted: "KYC_SUBMITTED",
  KycActionRequired: "KYC_ACTION_REQUIRED",
  KycApproved: "KYC_APPROVED",
  KycRejected: "KYC_REJECTED",
  ReservationExpiring: "RESERVATION_EXPIRING",
  AgreementExpiring: "AGREEMENT_EXPIRING",
  RentEscalationApproaching: "RENT_ESCALATION_APPROACHING",
  MoveInApproaching: "MOVE_IN_APPROACHING",
  MoveOutStatusChanged: "MOVE_OUT_STATUS_CHANGED",
} as const;

export type NotificationEventType =
  (typeof NotificationEventType)[keyof typeof NotificationEventType];

export const NotificationChannel = {
  InApp: "IN_APP",
  Email: "EMAIL",
  WhatsApp: "WHATSAPP",
  Sms: "SMS",
} as const;

export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

export const NotificationDeliveryStatus = {
  Pending: "PENDING",
  Queued: "QUEUED",
  Delivered: "DELIVERED",
  Failed: "FAILED",
  DeadLetter: "DEAD_LETTER",
  Skipped: "SKIPPED",
} as const;

export type NotificationDeliveryStatus =
  (typeof NotificationDeliveryStatus)[keyof typeof NotificationDeliveryStatus];
