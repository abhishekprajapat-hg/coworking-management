# Testing Guide

Run the complete local verification bundle:

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
pnpm build
pnpm audit --audit-level moderate
```

API integration tests use `mongodb-memory-server`. Playwright tests mock browser API responses for
tenant and final-system journeys, while backend integration tests verify the actual authorization,
isolation, billing, allocation, KYC, operations, reporting and audit rules.
