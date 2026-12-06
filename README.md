# HostelFlow

Production-quality multi-tenant Hostel & PG Management SaaS built with Next.js App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui, Prisma ORM, Neon PostgreSQL, Auth.js v5, `decimal.js`, Recharts, Vitest, and Playwright.

The product specification is [hostel-management-prd.md](hostel-management-prd.md) (Phase 1 commercial MVP: FR-01 through FR-17, excluding deferred FR-05 CSV import as documented in [docs/PRD-SUMMARY.md](docs/PRD-SUMMARY.md)).

## Architecture & Core Modules

- **Auth, Multi-Tenancy & RBAC**: Auth.js v5 (`Credentials` + JWT validated against `User.sessionVersion` and `Membership.status` in PostgreSQL on every request), 4 staff roles (`OWNER`, `ADMINISTRATOR`, `ACCOUNTANT`, `MAINTENANCE`) + Resident portal role, and property-level authorization (`PropertyAssignment`).
- **Properties, Rooms & Inventory**: Organization setup, plan bed quotas, property billing/notice rules, staff invitations (`/invite/[token]`), Building -> Floor -> RoomType -> Room -> Bed hierarchy, and sellable vacancy derived from `BedAllocation` (`ACTIVE`/`RESERVED`) with independent `MAINTENANCE` bed locks.
- **Residents & Bed Allocations**: Resumable onboarding, emergency contact, masked last-4 ID metadata, portal login linking, transactional `SELECT ... FOR UPDATE` + partial unique indexes preventing double/overlapping allocations, rules-acknowledged check-in, and atomic bed transfers.
- **Billing, Payments, Ledger & Checkout**: `decimal.js` arithmetic (`NUMERIC(14,2)` INR), idempotent monthly cycle billing with mid-month proration, explicit payment confirmation lifecycle (`PENDING` / `CONFIRMED` / `FAILED` / `REVERSED`), `idempotencyKey` protection, append-only resident financial ledger, segregated `SecurityDeposit` liability, checkout notice/deductions/capped refunds, and operating expenses.
- **Maintenance, Notifications & Resident Portal**: Work-order lifecycle with `TicketEvent` timelines, property announcements, `(userId, dedupeKey)`-deduplicated rent reminders, and a strictly isolated Resident Portal (`/portal`, `/portal/payments`, `/portal/complaints`, `/portal/notices`, `/portal/documents`).
- **Operations Dashboard & CSV Exports**: Recharts bed occupancy and monthly cashflow visualizations (`/overview`), operational reporting (`/reports`), and formula-safe CSV downloads (`/api/exports/[type]`).

## Requirements

- Node.js 20.12 or newer
- npm 10+
- PostgreSQL database (Neon recommended)

## Local Setup

```bash
npm install
cp .env.example .env
```

Set the environment variables in `.env` (never commit `.env`):

- `DATABASE_URL` — Neon pooled PostgreSQL connection string
- `DIRECT_URL` — Neon direct PostgreSQL connection string for Prisma migrations
- `AUTH_SECRET` — Random 32+ byte secret (`openssl rand -base64 32`)
- `NEXTAUTH_URL` — App base URL (`http://localhost:3000` locally)

If branching or isolating a database in Neon, ensure `DATABASE_URL` and `DIRECT_URL` point to your target branch/database before migrating:

```bash
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo Accounts (`npm run db:seed`)

All seeded accounts share password `HostelFlow#2026` (assessment demo data):

| Role          | Email                           | Scope                                                               |
| ------------- | ------------------------------- | ------------------------------------------------------------------- |
| Owner         | `owner@aaravresidency.in`       | All properties (`Koramangala Boys PG`, `Indiranagar Studio Hostel`) |
| Administrator | `admin@aaravresidency.in`       | `Koramangala Boys PG` only                                          |
| Accountant    | `accountant@aaravresidency.in`  | Finance & reporting across both properties                          |
| Maintenance   | `maintenance@aaravresidency.in` | `Koramangala Boys PG` maintenance queue                             |
| Resident      | `resident1@aaravresidency.in`   | Resident portal (`Rohan Verma`, Bed `101-A`)                        |

## Scripts

| Command                    | Purpose                                |
| -------------------------- | -------------------------------------- |
| `npm run dev`              | Start Next.js dev server               |
| `npm run build`            | Run production build (`next build`)    |
| `npm run lint`             | Run ESLint                             |
| `npm run format:check`     | Check Prettier formatting              |
| `npm run typecheck`        | Run TypeScript (`tsc --noEmit`)        |
| `npm run test`             | Run Vitest unit tests (`tests/unit`)   |
| `npm run test:integration` | Run Vitest DB/RBAC integration tests   |
| `npm run test:e2e`         | Run Playwright E2E suite (`tests/e2e`) |
| `npm run db:validate`      | Validate `prisma/schema.prisma`        |
| `npm run db:generate`      | Generate Prisma Client                 |
| `npm run db:seed`          | Seed demo organization and accounts    |

## Vercel + Neon Deployment Checklist

1. Provision a Neon PostgreSQL database and copy both the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings.
2. Run `npx prisma migrate deploy` and optionally `npm run db:seed` against the production database.
3. Import the GitHub repository into Vercel:
   - Framework Preset: **Next.js**
   - Build Command: `npx prisma generate && npm run build`
   - Environment Variables: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXTAUTH_URL` (your `https://<project>.vercel.app` URL).
4. Deploy and verify `GET /api/health` returns `200 OK` and role-based login redirects cleanly to `/overview` and `/portal`.

## Documentation

- [PRD summary and out-of-scope requirements](docs/PRD-SUMMARY.md)
- [System architecture](docs/SYSTEM-ARCHITECTURE.md)
- [Database schema](docs/DATABASE-SCHEMA.md)
- [Development phases](docs/DEVELOPMENT-PHASES.md)
- [AI development log](docs/AI-DEVELOPMENT-LOG.md)
- [Testing report](docs/TESTING-REPORT.md)
