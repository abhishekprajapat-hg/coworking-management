# KYC and Document Management

Phase 5 adds secure KYC and private document management.

## KYC States

- NOT_STARTED
- SUBMITTED
- UNDER_REVIEW
- MORE_INFO_REQUIRED
- APPROVED
- REJECTED
- EXPIRED

## Requirements

KYC requirements are configurable per operator. Defaults include company PAN, GST certificate, certificate of incorporation, authorized person PAN, authorized person identity proof, address proof, employee identity proof, signed agreement, and other documents.

## Security Rules

- Files are stored through a private storage abstraction.
- Development uses a local private storage adapter under `.private-storage`.
- APIs never return filesystem paths, object keys, or raw storage URLs.
- Download access is issued through short-lived private tokens.
- Uploads validate size, extension, detected MIME type, and file signature.
- Executable uploads are blocked.
- Malware scanning is abstracted behind a provider interface.
- Document contents and full identity numbers are not logged.
- Operator scope and TenantCompany scope are both checked before access.

## Review Rules

- Rejection and more-information requests require reviewer remarks.
- Review actions store reviewer identity and timestamps.
- Approval calculates KYC expiry from uploaded document expiry dates.
- Upload, view token creation, download, approval, rejection, and information request actions are audited.
