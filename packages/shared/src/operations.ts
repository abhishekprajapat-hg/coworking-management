export const TicketPriority = {
  Low: "LOW",
  Medium: "MEDIUM",
  High: "HIGH",
  Urgent: "URGENT",
} as const;

export type TicketPriority = (typeof TicketPriority)[keyof typeof TicketPriority];

export const TicketStatus = {
  Open: "OPEN",
  Assigned: "ASSIGNED",
  InProgress: "IN_PROGRESS",
  WaitingForTenant: "WAITING_FOR_TENANT",
  Resolved: "RESOLVED",
  Closed: "CLOSED",
  Reopened: "REOPENED",
} as const;

export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

export const VisitorApprovalStatus = {
  Pending: "PENDING",
  Approved: "APPROVED",
  Rejected: "REJECTED",
  Cancelled: "CANCELLED",
} as const;

export type VisitorApprovalStatus =
  (typeof VisitorApprovalStatus)[keyof typeof VisitorApprovalStatus];

export const MeetingBookingStatus = {
  Requested: "REQUESTED",
  Approved: "APPROVED",
  Rejected: "REJECTED",
  Cancelled: "CANCELLED",
} as const;

export type MeetingBookingStatus = (typeof MeetingBookingStatus)[keyof typeof MeetingBookingStatus];

export const AnnouncementAudience = {
  OperatorWide: "OPERATOR_WIDE",
  Location: "LOCATION",
  Tenant: "TENANT",
} as const;

export type AnnouncementAudience = (typeof AnnouncementAudience)[keyof typeof AnnouncementAudience];
