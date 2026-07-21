# The Office on Rent

Production-ready Coworking Space Management System foundation.

This repository currently includes all planned implementation phases through the final reporting and hardening phase. Phase 1 created the TypeScript monorepo and application foundation. Phase 2 adds authentication, secure sessions, multi-operator isolation, RBAC, invitations, password workflows, security audit events, and protected frontend routes. Phase 3 adds coworking property and inventory management foundations. Phase 4 adds tenant companies and tenant members. Phase 5 adds secure KYC and private document management. Phase 6 adds quotations, reservations, and conflict-safe cabin or seat allocation. Phase 7 adds agreements, manual signature workflow, onboarding completion, move-in, renewal, termination, and allocation release through validated business transitions. Phase 8 adds INR billing, GST, invoices, credit notes, payments, security deposit ledger, recurring schedules, PDFs, and tenant account statements. Phase 9 adds the responsive tenant portal. Phase 10 adds Redis-backed notifications, reminders and background jobs. Phase 11 adds operational tools for support, visitors, meeting rooms and announcements. The final phase adds reporting, audit search, security hardening, deployment artifacts and complete verification.

## Stack

- pnpm workspaces
- TypeScript
- React + Vite
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form + Zod
- Node.js + Express
- MongoDB + Mongoose
- Docker Compose
- Vitest
- Playwright later

## Quick Start

```bash
pnpm install
cp .env.example .env
docker compose up -d
pnpm dev
```

The default web app runs on `http://localhost:5173`.
The API runs on `http://localhost:4000`.

## Scripts

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
pnpm build
pnpm seed
```

## Environment

Copy `.env.example` to `.env` for local development. Missing or invalid required variables fail safely during application startup.

Required API variables:

- `API_PORT`
- `API_HOST`
- `MONGODB_URI`
- `CORS_ORIGIN`
- `LOG_LEVEL`
- `ACCESS_TOKEN_SECRET`

Required web variables:

- `VITE_API_BASE_URL`

## Production And Operations

- [Architecture](docs/architecture.md)
- [API documentation](docs/api.md)
- [Database schema](docs/database.md)
- [RBAC matrix](docs/rbac-matrix.md)
- [Security guide](docs/security.md)
- [Business rules](docs/business-rules.md)
- [Testing guide](docs/testing-guide.md)
- [Deployment guide](docs/deployment-guide.md)
- [Backup and restore](docs/backup-restore.md)
- [Production checklist](docs/production-checklist.md)
