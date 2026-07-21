export const OperationalStatus = {
  Active: "ACTIVE",
  UnderMaintenance: "UNDER_MAINTENANCE",
  Blocked: "BLOCKED",
  Inactive: "INACTIVE",
} as const;

export type OperationalStatus = (typeof OperationalStatus)[keyof typeof OperationalStatus];

export const CabinType = {
  PrivateOffice: "PRIVATE_OFFICE",
  MeetingRoom: "MEETING_ROOM",
  DedicatedDesk: "DEDICATED_DESK",
  Custom: "CUSTOM",
} as const;

export type CabinType = (typeof CabinType)[keyof typeof CabinType];

export const AvailableStatuses: OperationalStatus[] = [OperationalStatus.Active];
