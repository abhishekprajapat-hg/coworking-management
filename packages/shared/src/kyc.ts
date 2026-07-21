export const KycState = {
  NotStarted: "NOT_STARTED",
  Submitted: "SUBMITTED",
  UnderReview: "UNDER_REVIEW",
  MoreInfoRequired: "MORE_INFO_REQUIRED",
  Approved: "APPROVED",
  Rejected: "REJECTED",
  Expired: "EXPIRED",
} as const;

export type KycState = (typeof KycState)[keyof typeof KycState];

export const KycRequirementType = {
  CompanyPan: "COMPANY_PAN",
  GstCertificate: "GST_CERTIFICATE",
  CertificateOfIncorporation: "CERTIFICATE_OF_INCORPORATION",
  AuthorizedPersonPan: "AUTHORIZED_PERSON_PAN",
  AuthorizedPersonIdentityProof: "AUTHORIZED_PERSON_IDENTITY_PROOF",
  AddressProof: "ADDRESS_PROOF",
  EmployeeIdentityProof: "EMPLOYEE_IDENTITY_PROOF",
  SignedAgreement: "SIGNED_AGREEMENT",
  Other: "OTHER",
} as const;

export type KycRequirementType = (typeof KycRequirementType)[keyof typeof KycRequirementType];

export const DocumentStatus = {
  Uploaded: "UPLOADED",
  Accepted: "ACCEPTED",
  Rejected: "REJECTED",
  Archived: "ARCHIVED",
} as const;

export type DocumentStatus = (typeof DocumentStatus)[keyof typeof DocumentStatus];
