export const TenantCompanyStatus = {
  Lead: "LEAD",
  Onboarding: "ONBOARDING",
  Active: "ACTIVE",
  Suspended: "SUSPENDED",
  MoveOutRequested: "MOVE_OUT_REQUESTED",
  MovedOut: "MOVED_OUT",
  Archived: "ARCHIVED",
} as const;

export type TenantCompanyStatus = (typeof TenantCompanyStatus)[keyof typeof TenantCompanyStatus];

export const TenantCompanyType = {
  PrivateLimited: "PRIVATE_LIMITED",
  Llp: "LLP",
  Partnership: "PARTNERSHIP",
  Proprietorship: "PROPRIETORSHIP",
  Individual: "INDIVIDUAL",
  Other: "OTHER",
} as const;

export type TenantCompanyType = (typeof TenantCompanyType)[keyof typeof TenantCompanyType];

export const TenantMemberAccessStatus = {
  Invited: "INVITED",
  Active: "ACTIVE",
  Deactivated: "DEACTIVATED",
  Archived: "ARCHIVED",
} as const;

export type TenantMemberAccessStatus =
  (typeof TenantMemberAccessStatus)[keyof typeof TenantMemberAccessStatus];

export const CommunicationMethod = {
  Email: "EMAIL",
  Phone: "PHONE",
  WhatsApp: "WHATSAPP",
} as const;

export type CommunicationMethod = (typeof CommunicationMethod)[keyof typeof CommunicationMethod];
