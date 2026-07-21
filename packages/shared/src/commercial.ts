export const RentalType = {
  FullCabin: "FULL_CABIN",
  SelectedSeats: "SELECTED_SEATS",
  SharedCabin: "SHARED_CABIN",
} as const;

export type RentalType = (typeof RentalType)[keyof typeof RentalType];

export const QuotationItemType = {
  CabinRent: "CABIN_RENT",
  PerSeatRent: "PER_SEAT_RENT",
  Maintenance: "MAINTENANCE",
  Utilities: "UTILITIES",
  SetupFee: "SETUP_FEE",
  OptionalServices: "OPTIONAL_SERVICES",
  Discount: "DISCOUNT",
  Taxes: "TAXES",
  SecurityDeposit: "SECURITY_DEPOSIT",
} as const;

export type QuotationItemType = (typeof QuotationItemType)[keyof typeof QuotationItemType];

export const QuotationState = {
  Draft: "DRAFT",
  Sent: "SENT",
  Accepted: "ACCEPTED",
  Rejected: "REJECTED",
  Expired: "EXPIRED",
  Cancelled: "CANCELLED",
} as const;

export type QuotationState = (typeof QuotationState)[keyof typeof QuotationState];

export const ReservationState = {
  Pending: "PENDING",
  Active: "ACTIVE",
  Expired: "EXPIRED",
  Converted: "CONVERTED",
  Cancelled: "CANCELLED",
} as const;

export type ReservationState = (typeof ReservationState)[keyof typeof ReservationState];

export const AllocationState = {
  Scheduled: "SCHEDULED",
  Active: "ACTIVE",
  Ended: "ENDED",
  Cancelled: "CANCELLED",
} as const;

export type AllocationState = (typeof AllocationState)[keyof typeof AllocationState];

export const InventoryLockKind = {
  Reservation: "RESERVATION",
  Allocation: "ALLOCATION",
} as const;

export type InventoryLockKind = (typeof InventoryLockKind)[keyof typeof InventoryLockKind];
