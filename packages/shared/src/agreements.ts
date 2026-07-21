export const AgreementState = {
  Draft: "DRAFT",
  SentForSignature: "SENT_FOR_SIGNATURE",
  Signed: "SIGNED",
  Active: "ACTIVE",
  Expiring: "EXPIRING",
  Expired: "EXPIRED",
  Terminated: "TERMINATED",
  Renewed: "RENEWED",
} as const;

export type AgreementState = (typeof AgreementState)[keyof typeof AgreementState];

export const SignatureStatus = {
  NotStarted: "NOT_STARTED",
  Sent: "SENT",
  Signed: "SIGNED",
  Declined: "DECLINED",
} as const;

export type SignatureStatus = (typeof SignatureStatus)[keyof typeof SignatureStatus];

export const BillingFrequency = {
  Monthly: "MONTHLY",
  Quarterly: "QUARTERLY",
  Annually: "ANNUALLY",
} as const;

export type BillingFrequency = (typeof BillingFrequency)[keyof typeof BillingFrequency];

export const ChecklistItemStatus = {
  Pending: "PENDING",
  Completed: "COMPLETED",
  Waived: "WAIVED",
} as const;

export type ChecklistItemStatus = (typeof ChecklistItemStatus)[keyof typeof ChecklistItemStatus];
