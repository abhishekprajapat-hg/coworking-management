# Local Development

## Prerequisites

- Node.js 22 or newer
- pnpm 10 or newer
- Docker Desktop with Docker Compose for MongoDB and Redis

## Setup

```bash
pnpm install
cp .env.example .env
docker compose up -d
```

## Run Locally

```bash
pnpm dev
```

API:

```bash
pnpm dev:api
```

Web:

```bash
pnpm dev:web
```

## Verify

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
pnpm build
```

## Seed Development Data

```bash
pnpm seed
```

The seed framework is idempotent. It currently creates or reuses a development operator record only, so later modules have a safe place to attach operator-scoped seed records.

Phase 2 seeds one development user for every initial role. Each seeded account uses:

```text
ChangeMe123!
```

Example email:

```text
operator.admin@theofficeonrent.local
```

Phase 3 also seeds two locations, floors, amenities, and active/blocked/maintenance cabins with generated seats.

Phase 4 seeds two tenant companies and several tenant members.

Phase 5 seeds default KYC requirements. Development document uploads are stored under `.private-storage`, which is ignored by git.

Phase 6 seeds an example draft quotation for the active 4-seat cabin. Reservations and allocations are not pre-seeded so local availability starts clean.

Phase 7 uses a manual signature provider for development. Agreement prerequisites default to requiring approved KYC and a paid deposit unless changed through the agreement prerequisite endpoint. Signed agreement uploads are stored under `.private-storage/agreements`.

Phase 8 seeds a default Rajasthan GST tax configuration with `INV`, `CN`, and `PAY` numbering prefixes. Billing schedules and invoices are created through the API so local runs remain idempotent.

Phase 9 adds Playwright E2E tests for tenant portal primary journeys. The tests run against the Vite web app with mocked API route data.

Phase 10 adds Redis-backed notification jobs. Run the API and worker separately when testing queued delivery:

```bash
pnpm dev:api
pnpm --filter @the-office-on-rent/api dev:worker
```

The development provider records `logged_only` responses and does not send real email, WhatsApp or SMS messages.

Phase 11 seeds a board room, a welcome support ticket and an operator-wide announcement for local
operations testing.

## Health Checks

```bash
curl http://localhost:4000/health
curl http://localhost:4000/ready
```

`/ready` returns `503` until MongoDB is connected.
