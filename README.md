# HostelFlow

Production-quality multi-tenant Hostel & PG Management SaaS built with Next.js App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui, Prisma ORM, Neon PostgreSQL, Auth.js v5, `decimal.js`, Recharts, Vitest, and Playwright.

The product specification is [hostel-management-prd.md](hostel-management-prd.md) (Phase 1 commercial MVP: FR-01 through FR-17, including FR-04 private document storage and FR-05 bulk CSV import as documented in [docs/PRD-SUMMARY.md](docs/PRD-SUMMARY.md)).

## Architecture & Core Modules

- **Auth, Multi-Tenancy, Security & RBAC**: Auth.js v5 (`Credentials` + encrypted JWT session validated against `User.sessionVersion`, `User.lockedUntil`, and `Membership.status` in PostgreSQL on every request, deduplicated per RSC request via React `cache()`), DB-backed login rate limiting & progressive lockout, optional email verification, hydration-safe `/login` controls, HTTP security headers in `next.config.ts` (`X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` frame/base/form/object rules, `Referrer-Policy`, `Permissions-Policy`), 4 staff roles (`OWNER`, `ADMINISTRATOR`, `ACCOUNTANT`, `MAINTENANCE`) + Resident portal role, and property-level authorization (`PropertyAssignment`).
- **Properties, Rooms & Inventory**: Organization setup, plan bed quotas, property billing/notice/late-fee rules, staff invitations (`/invite/[token]`), Building -> Floor -> RoomType -> Room -> Bed hierarchy, and sellable vacancy derived from `BedAllocation` (`ACTIVE`/`RESERVED`) with independent `MAINTENANCE` bed locks.
- **Residents, Private Documents & Bulk Import**: Resumable onboarding, emergency contact, private binary ID uploads (max 4 MB) stored in PostgreSQL (`ResidentDocumentBlob`) with magic-byte validation and server-side access checks (`/api/documents/[id]`), FR-05 bulk resident CSV import (`/imports`, max 4 MB) with template download, dry-run preview, duplicate & idempotency protection, dated opening balances, transactional `SELECT ... FOR UPDATE` + partial unique indexes, rules-acknowledged check-in, and atomic bed transfers.
- **Billing, Payments, Ledger & Checkout**: `decimal.js` arithmetic (`NUMERIC(14,2)` INR), transaction-safe `InvoiceSequence` numbering, idempotent monthly cycle billing with mid-month proration and persisted `dueDate`, configurable non-compounding late fees (`FIXED` / `PERCENTAGE`, grace period, cap, duplicate guard), downloadable PDF invoices (`/api/invoices/[id]/pdf`), explicit payment confirmation lifecycle, `idempotencyKey` protection, append-only resident financial ledger, segregated `SecurityDeposit` liability, maker-checker checkout governance (distinct requester/deduction creator vs approver), atomic dues netting against deposits, and operating expenses.
- **Maintenance, Notifications & Resident Portal**: Work-order lifecycle with `TicketEvent` timelines, property announcements, `(userId, dedupeKey)`-deduplicated rent reminders, and a strictly isolated Resident Portal (`/portal`, `/portal/payments`, `/portal/complaints`, `/portal/notices`, `/portal/documents`).
- **Operations Dashboard & Multi-Format Exports**: Recharts bed occupancy and monthly cashflow visualizations (`/overview`), operational reporting (`/reports`), and formula-safe CSV, Excel (`.xlsx`), and PDF downloads (`/api/exports/[type]?format=csv|xlsx|pdf`).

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
- `AUTH_URL` — App base URL for Auth.js v5 (`http://localhost:3000` locally)
- `ENABLE_DEMO_LOGIN` — `"true"` for local/non-production demo shortcuts; keep `"false"` in production
- `SEED_DEMO_PASSWORD` — Optional override for `npm run db:seed` / `npm run db:seed:test` password in non-production environments
- `REQUIRE_EMAIL_VERIFICATION` — Optional (`"false"` by default); set `"true"` only if `RESEND_API_KEY` and a verified `EMAIL_FROM` sender are configured and mandatory email verification is desired
- `RESEND_API_KEY` / `EMAIL_FROM` — Optional Resend API credentials (`RESEND_API_KEY` unset means email verification stays optional and non-blocking)

If branching or isolating a database in Neon, ensure `DATABASE_URL` and `DIRECT_URL` point to your target branch/database before migrating:

```bash
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo Accounts (`npm run db:seed`)

All seeded accounts use the password configured in `SEED_DEMO_PASSWORD` when running `npm run db:seed` (do not expose or enable demo quick-fill login in production — keep `ENABLE_DEMO_LOGIN="false"` in production environments):

| Role          | Email                           | Scope                                                               |
| ------------- | ------------------------------- | ------------------------------------------------------------------- |
| Owner         | `owner@aaravresidency.in`       | All properties (`Koramangala Boys PG`, `Indiranagar Studio Hostel`) |
| Administrator | `admin@aaravresidency.in`       | `Koramangala Boys PG` only                                          |
| Accountant    | `accountant@aaravresidency.in`  | Finance & reporting across both properties                          |
| Maintenance   | `maintenance@aaravresidency.in` | `Koramangala Boys PG` maintenance queue                             |
| Resident      | `resident1@aaravresidency.in`   | Resident portal (`Rohan Verma`, Bed `101-A`)                        |

## Scripts

| Command                    | Purpose                                      |
| -------------------------- | -------------------------------------------- |
| `npm run dev`              | Start Next.js dev server                     |
| `npm run build`            | Run production build (`next build`)          |
| `npm run lint`             | Run ESLint                                   |
| `npm run format`           | Format codebase with Prettier                |
| `npm run format:check`     | Check Prettier formatting                    |
| `npm run typecheck`        | Run TypeScript (`tsc --noEmit`)              |
| `npm run test`             | Run Vitest unit tests (`tests/unit`)         |
| `npm run test:integration` | Run Vitest DB/RBAC integration tests         |
| `npm run test:e2e`         | Run Playwright E2E suite (`tests/e2e`)       |
| `npm run db:validate`      | Validate `prisma/schema.prisma`              |
| `npm run db:generate`      | Generate Prisma Client                       |
| `npm run db:seed`          | Seed demo organization and accounts          |
| `npm run db:migrate:test`  | Apply Prisma migrations on `hostelflow_test` |
| `npm run db:seed:test`     | Seed `hostelflow_test` via `jiti`            |

## Product Disclosures (MVP Scope & External Services)

- **Plan Tier & Bed Quotas (FR-17)**: Organization plan labels (`FREE`, `STARTER`, `PROFESSIONAL`) and `bedQuota` capacity enforcement are enforced on the server inside PostgreSQL. Automated SaaS subscription checkout, paid upgrades, renewals, and external billing webhooks are **not** implemented in this release.
- **In-App Notifications Only (FR-13) & Optional Email Verification**: Property announcements and rent reminder alerts are stored and displayed in-app only (`/announcements`, `/portal/notices`, and resident `Notification` inbox). External SMS and WhatsApp messaging channels are **not** integrated. Verification email tokens (`/verify-email`) are implemented and available optionally via Resend (`RESEND_API_KEY` + `EMAIL_FROM`) when `REQUIRE_EMAIL_VERIFICATION="true"`, and remain non-blocking (`REQUIRE_EMAIL_VERIFICATION="false"`) when Resend is unconfigured.
- **Payment Recording**: Rent receipts and security deposits are recorded and reconciled internally with idempotency keys and maker-checker settlement controls; there is no live payment gateway checkout.

## Vercel + Neon Deployment Checklist

1. Provision a Neon PostgreSQL database and copy both the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings.
2. Run `npx prisma migrate deploy` (and optionally `npm run db:seed` only on staging/demo environments with a strong `SEED_DEMO_PASSWORD`).
3. Import the GitHub repository into Vercel:
   - Framework Preset: **Next.js**
   - Build Command: `npx prisma generate && npm run build`
   - Environment Variables (Production-only DB secrets): `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_URL` (`https://hostelflow-one.vercel.app`), `ENABLE_DEMO_LOGIN="false"`, and `REQUIRE_EMAIL_VERIFICATION="false"` (optional `RESEND_API_KEY` + `EMAIL_FROM` only required if enabling `REQUIRE_EMAIL_VERIFICATION="true"`).
4. Deploy and verify `GET /api/health` returns `200 OK` and role-based login redirects cleanly to `/overview` and `/portal`.

## Documentation

- [PRD summary and out-of-scope requirements](docs/PRD-SUMMARY.md)
- [System architecture](docs/SYSTEM-ARCHITECTURE.md)
- [Database schema](docs/DATABASE-SCHEMA.md)
- [Development phases](docs/DEVELOPMENT-PHASES.md)
- [AI development log](docs/AI-DEVELOPMENT-LOG.md)
- [Testing report](docs/TESTING-REPORT.md)
