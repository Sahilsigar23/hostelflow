# AI development log

This file records work done in this repository. It does not invent test runs. Results are filled after the commands finish.

## Planning

- Read `hostel-management-prd.md` (FR-01 through FR-41, journeys, UI, non-functional requirements, roadmap).
- Inspected the workspace. It contained only the PRD. It was not a git repository.
- Proposed a commercial MVP inside FR-01–FR-17 and deferred FR-18–FR-41.
- The plan was approved with refinements: keep that scope, document every deferred requirement, server-side authorization, decimal and idempotent money operations, database-level allocation integrity, demo data for two properties and five roles, resident accounts linked to resident rows, no extra dependencies, test each phase, and do not commit or push without confirmation.

## Phase 1

- Created the Next.js 16.5.0 app in this folder with `create-next-app` (`--ts --tailwind --eslint --app --src-dir --use-npm --disable-git`). The PRD was moved aside during scaffolding and restored.
- `npm install next-auth@5` failed because that version tag does not exist. Installed `next-auth@5.0.0-beta.32` (`beta` dist-tag).
- Prisma 7.10.1 was installed by default, then replaced with Prisma 6.19.3 and `@prisma/client` 6.19.3 because Prisma 7 requires a newer Node than v20.12.0.
- A second `npm install` of the dev tools failed once with `Cannot read properties of null (reading 'edgesOut')`. The following install, which also downgraded Prisma, completed.
- Initialized shadcn/ui with `npx shadcn@latest init --defaults --yes --no-monorepo`. It added the button component, `src/lib/utils.ts`, and CSS variables.
- Wired Geist to `--font-sans`. The generated theme set `--font-sans: var(--font-sans)`, which does not point at the loaded font.
- Set the light-theme primary and ring to a teal accent.
- Added empty module folders, Prisma schema without models, `.env.example`, Vitest, Playwright, and docs.
- Did not commit or push.

- Stored the Neon pooled URL and the matching direct host (same credentials, host without `-pooler`) in `.env`. `.env` is gitignored. The password is not copied into docs or the example env file.
- `SELECT 1` succeeded on both the pooled and direct hosts. The schema still has no models, and no migration was applied.
- Lint, typecheck, unit test, Playwright, and `npm run build` passed. Details and the failed first attempts are in [TESTING-REPORT.md](TESTING-REPORT.md).
- Did not commit or push.

## Phase 1 Review & Repository Audit (6 December 2026, evening)

- Inspected the full repository and verified that `prisma/schema.prisma` (35 models, 18 enums) and `prisma/migrations/20261206124000_init/migration.sql` were already drafted locally after the initial docs, while `src/lib/*`, `src/modules/*`, `prisma/seed.ts`, and product routes remain unimplemented.
- Verified installed `@auth/core@0.41.3` (`next-auth@5.0.0-beta.32`): confirmed `Credentials` always writes an encrypted JWT cookie and never calls `adapter.createSession()`, so Phase 2 will use `Credentials` + `session: { strategy: "jwt" }` backed by server-side `User.sessionVersion` and `Membership.status` verification in PostgreSQL.
- Ran read-only Neon inspection against `neondb`: found applied migration `20261206091232_init` and 27 tables containing existing rows from an earlier schema; documented a non-destructive reconciliation strategy before Phase 2.
- Corrected entity counts (35 models, 18 enums) and documented the FR-05 PRD deviation across `docs/`.
- Re-verified Prettier format check, ESLint, TypeScript (`tsc --noEmit`), `prisma validate`, `prisma generate`, Vitest, Playwright, and `next build`. Did not modify Neon or commit/push.
- Committed Phase 1 baseline at `063103f` (`chore: initialize Next.js application and tooling`).

## Phase 2

- Created isolated Neon database `hostelflow_dev` and pointed `.env` (`DATABASE_URL` and `DIRECT_URL`) at `/hostelflow_dev`, leaving `neondb` and its `20261206091232_init` tables/data untouched.
- Applied `20261206124000_init` and created/applied `20261206184000_phase2_refinements_and_constraints` (adding `Expense.organizationId`/`createdById`, `Ticket.roomId`/`bedId`, `Notification.dedupeKey`, and partial unique indexes `BedAllocation_active_bed_unique` and `BedAllocation_active_resident_unique`).
- Implemented `prisma/seed.ts` (`npm run db:seed` via `jiti`) with idempotent demo data for `Aarav Residency` (2 properties, 5 role accounts).
- Implemented `src/lib/db`, `src/lib/auth` (Auth.js v5 `Credentials` + `strategy: "jwt"` + `crypto.scrypt`), `src/lib/permissions` (DB `sessionVersion`, tenant, property, role, and resident guards separated cleanly from `next-auth` imports via `guards.ts` and `capabilities.ts`), `src/modules/auth/service.ts`, Server Actions (`src/app/actions/auth.ts`), `/login`, `/signup`, `/overview`, `/portal`, and `/api/health`.
- Fixed Next.js 16 `cacheComponents` prerendering on auth routes via `connection()` inside `getAuthenticatedUser()`, added `trustHost: true` for local/preview hosts, and used relative `redirect("/login")` in `logoutAction()`.
- Committed Phase 2 at `972f9db` (`feat: implement authentication and role permissions`).

## Phase 3

- Implemented `src/lib/validations/properties.ts`, `src/modules/organizations/service.ts`, `src/modules/properties/service.ts`, and `src/modules/organizations/staff-service.ts`.
- Added Server Actions (`src/app/actions/organizations.ts`, `properties.ts`, `staff.ts`), accessible `Dialog` and `ToastBanner` primitives, `/settings`, `/properties`, `/properties/[id]`, `/staff`, and `/invite/[token]`, and enabled navigation links in `DashboardShell`.
- Resolved Next.js 16 `cacheComponents` build requirement by awaiting `params` inside `<Suspense>` boundaries on `/invite/[token]` and `/properties/[id]`.
- Fixed `<LoginForm>` Suspense remounting during client hydration by isolating `useSearchParams()` inside `<InvitedNotice />`, and increased `PrismaClient` `transactionOptions` timeout (`15s`) for multi-step transactions over remote Neon.
- Wrote unit (`tests/unit/validations-org.test.ts`), integration (`tests/integration/properties-staff.test.ts`), and E2E (`tests/e2e/properties-staff.spec.ts`) tests; verified all checks, tests, and `next build` pass. Did not commit or push.
- Committed Phase 3 at `d85a2b4` (`feat: add organization and property management`).

## Phase 4

- Implemented `src/lib/validations/rooms.ts`, `src/modules/rooms/availability.ts` (pure canonical availability and physical vs. sellable bed metrics), `src/modules/rooms/service.ts` (cross-property floor/roomType checks, transactional `bedQuota` enforcement, independent `MAINTENANCE` blocking, and archival guards), and `src/app/actions/rooms.ts`.
- Built `/rooms` (`src/app/(dashboard)/rooms/page.tsx` and `src/components/rooms/rooms-board.tsx`) with summary metrics, property/status/search filters, explicit state labels + colors, room/bed creation & edit modals, and maintenance/archival confirmation dialogs; enabled `/rooms` in `DashboardShell`.
- Wrote unit (`tests/unit/rooms-availability.test.ts`), integration (`tests/integration/rooms.test.ts`), and E2E (`tests/e2e/rooms.spec.ts`) tests. Per optimized workflow, ran fast format, lint, and typecheck checks and deferred full test/build execution to Phase 8 QA.
- Committed Phase 4 at `03d472f` (`feat: implement room and bed inventory`).

## Phase 5

- Implemented `src/lib/validations/residents.ts`, `src/modules/residents/service.ts` (resumable onboarding, emergency contacts, last-4 ID metadata verification, optional portal login linking), and `src/modules/allocations/service.ts` (atomic `FOR UPDATE` row locking, `P2002` conflict handling, reservation/cancellation, rules-acknowledged check-in, and deadlock-free ordered-lock bed transfers preserving prior allocations on failure).
- Added Server Actions (`src/app/actions/residents.ts`, `allocations.ts`), `/residents` directory, `/residents/[id]` workspace with stay timeline & allocation/transfer dialogs, and enabled `Residents` in `DashboardShell`.
- Wrote unit (`tests/unit/validations-residents.test.ts`), integration (`tests/integration/allocations.test.ts`), and E2E (`tests/e2e/residents-allocations.spec.ts`) tests; deferred full suite execution to Phase 8 QA.

## Phase 6

- Implemented `src/lib/money.ts` (`decimal.js` `ROUND_HALF_UP` arithmetic, INR formatting, mid-month proration) and `src/lib/validations/finance.ts` (Zod schemas for cycles, invoice adjustments, payments, deposits, checkouts, and expenses).
- Implemented transactional financial services: `src/modules/billing/service.ts` (idempotent monthly cycle generation with mid-month proration and line adjustments), `src/modules/payments/service.ts` (idempotent payment recording, explicit `PENDING`/`CONFIRMED`/`FAILED`/`REVERSED` transitions, segregated `SecurityDeposit` capture), `src/modules/ledger/service.ts` (append-only resident ledger separation of rent vs. deposit liability), `src/modules/checkout/service.ts` (notices, deductions, capped refunds, physical exit bed release), and `src/modules/expenses/service.ts`.
- Added Server Actions (`billing.ts`, `payments.ts`, `checkout.ts`, `expenses.ts`), enabled `/billing`, `/payments`, `/checkout`, and `/expenses` in `DashboardShell`, added printable invoice & receipt views plus `/payments/ledger/[residentId]` and `/residents/[id]` ledger link.
- Wrote unit (`tests/unit/money.test.ts`), integration (`tests/integration/finance.test.ts`), and E2E (`tests/e2e/finance.spec.ts`) tests; deferred full suite execution to Phase 8 QA.

## Phase 7

- Implemented `src/lib/validations/operations.ts` and domain services: `src/modules/maintenance/service.ts` (ticket intake, staff assignment, `TicketEvent` timeline, `MAINTENANCE` workflow transitions, and alert dispatch), `src/modules/notifications/service.ts` (property announcements and `(userId, dedupeKey)`-deduplicated rent reminders), and `src/modules/portal/service.ts` (resident-only scoped home, invoices/payments/ledger, printable copies, complaints + reopen workflow, inbox alerts, and masked ID documents).
- Enabled `/maintenance` and `/announcements` in `DashboardShell`, enabled `/portal/*` sub-routes in `ResidentShell`, and created all Server Actions and App Router pages/views.
- Wrote unit (`tests/unit/validations-operations.test.ts`), integration (`tests/integration/operations-portal.test.ts`), and E2E (`tests/e2e/operations-portal.spec.ts`) tests; deferred full suite execution to Phase 8 QA.

## Phase 8 (Final QA & Reporting)

- Implemented `src/modules/reports/service.ts` (`getOperationalAnalytics`, `generateReportCsv`, and `csvEscape` formula-injection neutralization), `src/app/api/exports/[type]/route.ts`, Recharts `src/components/dashboard/overview-charts.tsx`, updated `src/app/(dashboard)/overview/page.tsx`, enabled `/reports` in `DashboardShell`, and built `src/components/reports/reports-view.tsx` + `src/app/(dashboard)/reports/page.tsx`.
- Hardened Prisma Neon connection timeouts in `src/lib/db/index.ts`, added `router.refresh()` state updates across `ResidentDetailView` actions, and finalized `README.md` with local setup and Vercel + Neon deployment instructions.
- Authored Phase 8 tests (`tests/unit/reports-csv.test.ts`, `tests/integration/reports.test.ts`, `tests/e2e/reports-overview.spec.ts`) and verified full static checks, production build, Vitest unit/integration suites, and Playwright E2E suite.

## Post-MVP Hardening & Production Readiness (`b2707ea`–`28f053e`)

- Polished UI shells and overview cards (`b2707ea`, `7bd293f`) and isolated `hostelflow_test` DB runner (`scripts/run-with-test-env.mjs`, `617ccd2`).
- Implemented `AuthRateLimit` IP/email throttling, progressive lockouts (`60s`/`300s`/`900s`), `EmailVerificationToken` + Resend HTTP API hook (`src/lib/email/mailer.ts`), and strict production `ENABLE_DEMO_LOGIN` disabled gating (`208f1b2`, `af17367`, `28f053e`); kept email verification optional (`REQUIRE_EMAIL_VERIFICATION="false"`) when Resend is unconfigured.
- Implemented atomic `InvoiceSequence` numbering (`reserveInvoiceSequenceRange`), checkout maker-checker approval separation & unpaid dues netting (`103c01f`), configurable non-compounding `FIXED`/`PERCENTAGE` late fees (`32441d4`), WinAnsi-safe PDF invoices and CSV/XLSX/PDF exports, 4 MB private PostgreSQL document blobs (`ResidentDocumentBlob`), and FR-05 idempotent bulk CSV import (`a53c7da`, `af17367`).
- Added GitHub Actions CI (`.github/workflows/ci.yml`), fixed `next typegen` CI typing (`1875cef`), provisioned `hostelflow_prod` with all 6 migrations, and verified CI run `48096096673` on `28f053e`.

## Pre-Submission Audit, Remediation & Production Release (`8c60788`)

- Fixed client refresh propagation by adding `router.refresh()` after successful mutations in `ResidentsDirectory`, `RoomsBoard`, `PropertiesView`, `StaffView`, and `PropertyDetailView`.
- Added React hydration readiness (`useSyncExternalStore`, `data-hydrated`, disabled quick-fill/submit controls until hydrated) to `LoginForm` plus shared Playwright auth helpers (`tests/e2e/helpers/auth.ts`).
- Reduced `/imports` and dashboard navigation latency by memoizing request-scoped auth/context helpers with React `cache()` in `src/lib/permissions/index.ts`, excluding `rowReportJson` from `listBulkImportBatches` list queries (`select:` instead of `include:`), and adding `prefetch={false}` to shell navigation links in `DashboardShell` and `ResidentShell`.
- Added HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` frame/base/form/object rules, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`.
- Unified CSV upload limits to 4 MB across shared limits (`src/lib/files/limits.ts`), server actions, domain validation, UI labels, docs, and unit tests.
- Removed unused packages (`@auth/prisma-adapter`, `react-hook-form`, `@hookform/resolvers`), declared `jiti` explicitly in `devDependencies`, updated `docs/*` to match actual schema/test/commit state (`40` models, `20` enums, `6` migrations), and verified two consecutive passing 16/16 Playwright E2E runs (`6.8m` and `6.7m`) plus full static checks, production build (`37/37` routes), unit (`41/41`), and integration (`29/29`) suites against `hostelflow_test`.
- Committed and pushed changes at `8c60788`, verified GitHub Actions CI run `48119606292` succeeded, deployed to Vercel production (`dpl_BLXY8S2ZpBvYSH6wquH1tLeH7waY`, `https://hostelflow-one.vercel.app`), and verified live HTTP security headers, `/api/health`, `/login` demo disabling, and `401` API access controls.
