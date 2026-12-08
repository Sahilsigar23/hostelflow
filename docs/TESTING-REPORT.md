# HostelFlow — Verification & Testing Report

**Verification Date:** 2026-12-08  
**Verified Code Commit on `main`:** `8c607881d65e34c4b7039157f09dd66bcb0fadc8` (`8c60788`)  
**Target Test Database:** `hostelflow_test` (isolated PostgreSQL test database loaded via `.env.test`, `scripts/run-with-test-env.mjs`, and `playwright.config.ts`; automated suites never target `hostelflow_dev`, legacy `neondb`, or `hostelflow_prod`).  
**Verification Principle:** Every status entry below reflects exact commands and observed outputs executed against commit `8c60788`, plus GitHub Actions CI run `48119606292` and live read-only smoke verification on Vercel deployment `dpl_BLXY8S2ZpBvYSH6wquH1tLeH7waY`. Prior intermediate failures discovered during QA are documented explicitly alongside their root causes and fixes.

## Executed Verification Summary

| Check                              | Exact Command                                                  | Outcome           | Scope & Observed Counts                                                                                             |
| ---------------------------------- | -------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| Code Formatting                    | `npm run format:check`                                         | Passed (`EXIT=0`) | `prettier --check .` (0 formatting warnings on `8c60788`)                                                           |
| ESLint                             | `npm run lint`                                                 | Passed (`EXIT=0`) | `eslint .` (0 errors, 0 warnings on `8c60788`)                                                                      |
| TypeScript Strict Check            | `npm run typecheck`                                            | Passed (`EXIT=0`) | `tsc --noEmit` (0 errors on `8c60788`)                                                                              |
| Prisma Schema Validation           | `npm run db:validate`                                          | Passed (`EXIT=0`) | `prisma validate` (`prisma/schema.prisma`: **40 models**, **20 enums**)                                             |
| Test Database Migrations           | `node scripts/run-with-test-env.mjs npx prisma migrate status` | Passed (`EXIT=0`) | `6` migrations applied cleanly on `hostelflow_test`                                                                 |
| Production Build                   | `npm run build`                                                | Passed (`EXIT=0`) | `next build` (Next.js 16.5.0 Turbopack, `37/37` routes compiled/generated)                                          |
| Vitest Unit Suite                  | `npm run test`                                                 | Passed (`EXIT=0`) | **15 test files, 41 / 41 tests passed** (`2.73s`)                                                                   |
| Vitest Integration Suite           | `npm run test:integration`                                     | Passed (`EXIT=0`) | **9 test files, 29 / 29 tests passed** on `hostelflow_test` (`606.47s`)                                             |
| Playwright E2E Suite (Run 1)       | `npm run test:e2e`                                             | Passed (`EXIT=0`) | **8 spec files, 16 / 16 tests passed** against `127.0.0.1:3001` (`6.8m`)                                            |
| Playwright E2E Suite (Run 2)       | `npm run test:e2e`                                             | Passed (`EXIT=0`) | **8 spec files, 16 / 16 tests passed** against `127.0.0.1:3001` (`6.7m`)                                            |
| GitHub Actions CI (`8c60788`)      | Workflow `CI`                                                  | Passed            | Commit [`8c60788`](https://github.com/Sahilsigar23/hostelflow/actions/runs/48119606292) passed full Postgres 16 CI  |
| Live Production Read-Only Checks   | HTTP `GET` checks vs `https://hostelflow-one.vercel.app`       | Passed            | Deployment `dpl_BLXY8S2ZpBvYSH6wquH1tLeH7waY` (`READY`): `/api/health` 200, security headers active, `/api/*` 401   |

## Unit Test Coverage (`npm run test` — 15 files, 41 tests)

- `tests/unit/auth-rate-limit.test.ts` (4 tests): progressive lockout escalation, proxy-aware email/IP key normalization, production vs non-production demo login flag gating, and optional Resend-gated email verification policy.
- `tests/unit/email-mailer.test.ts` (2 tests): Resend HTTP API dispatch reading env vars only, graceful failure handling, and zero API-key secret leakage in logs.
- `tests/unit/validations-auth.test.ts` (2 tests): signup/login Zod schemas.
- `tests/unit/permissions.test.ts` (4 tests): role capability matrix including distinct `checkout:request` and `checkout:approve` duties.
- `tests/unit/money.test.ts` (4 tests): `decimal.js` arithmetic, formatting, mid-month cycle bounds, and proration.
- `tests/unit/checkout-billing.test.ts` (2 tests): `parseInvoiceSequenceNumber` & `calculateNetRefundableDeposit`.
- `tests/unit/late-fees-and-exports.test.ts` (4 tests): `computeInvoiceDueDate`, non-compounding capped `computeLateFeeAmount`, `%PDF-` invoice/report PDF buffers, formula-safe `.xlsx` generation.
- `tests/unit/imports-and-files.test.ts` (4 tests): RFC-4180 CSV parser (BOM/CRLF/quoted strings), bulk import Zod validation (bed start date + opening-balance date/period), magic-byte 4 MB resident document validator, and 4 MB CSV size enforcement (`validateCsvByteSize`).
- `tests/unit/password.test.ts` (2 tests), `tests/unit/cn.test.ts` (1 test), `tests/unit/validations-operations.test.ts` (2 tests), `tests/unit/rooms-availability.test.ts` (3 tests), `tests/unit/validations-residents.test.ts` (3 tests), `tests/unit/validations-org.test.ts` (2 tests), `tests/unit/reports-csv.test.ts` (2 tests): all passed.

## Integration Test Coverage (`npm run test:integration` — 9 files, 29 tests on `hostelflow_test`)

- `tests/integration/auth-rbac.test.ts` (4 tests): property scoping, role restrictions, cross-tenant denial, `sessionVersion` revocation, partial unique index bed lock.
- `tests/integration/auth-security.test.ts` (4 tests): `Credentials.authorize` rate limiting, progressive account lockout + clear-on-success, per-IP throttling, email verification gating & single-use/expired token handling, graceful Resend failure recovery & resend.
- `tests/integration/properties-staff.test.ts` (3 tests): property hierarchy, archival guards, staff invite/accept/revoke lifecycle.
- `tests/integration/rooms.test.ts` (3 tests): role boundaries, maintenance blocks, bed quota enforcement.
- `tests/integration/allocations.test.ts` (3 tests): cross-property denial, concurrent bed allocation single winner, maintenance block & failed transfer rollback.
- `tests/integration/finance.test.ts` (4 tests): finance RBAC, proration/payments/deposit separation, atomic dues netting & concurrent invoice sequence allocation, grace-period/capped/non-compounding late fees with duplicate prevention and PDF invoice scoping.
- `tests/integration/operations-portal.test.ts` (2 tests): maintenance ticket lifecycle, resident portal isolation, deduplicated notifications.
- `tests/integration/reports.test.ts` (4 tests): role/property scoping for operational analytics, CSV, XLSX, and PDF exports.
- `tests/integration/documents-and-imports.test.ts` (2 tests): FR-04 private document uploads & cross-property/cross-resident access denial; FR-05 CSV preview, validation, duplicate detection, recoverable partial batch execution, and idempotent re-import.

## End-to-End Coverage (`npm run test:e2e`, Chromium on `127.0.0.1:3001`)

Executed twice back-to-back against seeded `hostelflow_test` (`ENABLE_DEMO_LOGIN="true"`):

- `tests/e2e/home.spec.ts` (1 test): marketing landing page CTAs.
- `tests/e2e/auth.spec.ts` (6 tests): unauthenticated redirects, invalid password handling, Owner, Resident, and Maintenance login/RBAC routing, mobile viewport overflow check.
- `tests/e2e/properties-staff.spec.ts` (2 tests): scoped Administrator denials, Owner settings/property/staff invite acceptance flow.
- `tests/e2e/rooms.spec.ts` (2 tests): Owner maintenance toggles and Accountant read-only inventory view.
- `tests/e2e/residents-allocations.spec.ts` (1 test): resident onboarding, immediate refreshed directory search, reservation, check-in, and stay timeline.
- `tests/e2e/finance.spec.ts` (1 test): Accountant billing cycle generation, payment recording, checkout page, and expense logging.
- `tests/e2e/operations-portal.spec.ts` (2 tests): Resident portal tickets/payments/notices/documents and staff maintenance/announcements.
- `tests/e2e/reports-overview.spec.ts` (1 test): Overview KPIs, Reports CSV/XLSX/PDF export downloads, `/imports` load, and Bulk CSV Import template endpoint.

## Issues Discovered & Resolved During Pre-Submission Remediation

1. **Client-side stale view & E2E hydration failures (observed before remediation)**: Full Playwright run on `28f053e` passed 14/16 and failed `tests/e2e/residents-allocations.spec.ts` (`No residents found` right after `"Onboarded Siddharth Mehta."` banner) and `tests/e2e/reports-overview.spec.ts` (early click on unhydrated quick-fill button; subsequent rerun timed out at `60_000ms` loading `/imports`).
   - **Fixes applied**: Added `router.refresh()` on success in `ResidentsDirectory`, `RoomsBoard`, `PropertiesView`, `StaffView`, and `PropertyDetailView`; added `useSyncExternalStore` hydration gating (`data-hydrated` + disabled until hydrated on `/login`) plus shared `tests/e2e/helpers/auth.ts`; memoized request-scoped `getAuthenticatedUser` / base staff & resident context loading with React `cache()` in `src/lib/permissions/index.ts`; excluded `rowReportJson` from `listBulkImportBatches` (`select:` instead of `include:`); disabled background sidebar `<Link prefetch={false}>` storms in `DashboardShell` / `ResidentShell`. Two consecutive full `npm run test:e2e` runs subsequently passed **16/16** (`6.8m` and `6.7m`).
2. **HTTP security headers & CSV size parity**: Added `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` (`frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`), `Referrer-Policy`, and `Permissions-Policy` in `next.config.ts` (verified locally via ephemeral `next start` and live on Vercel `https://hostelflow-one.vercel.app`); aligned bulk CSV upload cap to 4 MB (`src/lib/files/limits.ts`) and cleaned unused dependencies (`@auth/prisma-adapter`, `react-hook-form`, `@hookform/resolvers`) while explicitly adding `jiti@^2.7.0` to `devDependencies`.

## Live Production Verification (`https://hostelflow-one.vercel.app`)

Read-only HTTP checks executed against production deployment `dpl_BLXY8S2ZpBvYSH6wquH1tLeH7waY` (serving commit `8c60788`):

- `GET /`, `GET /login`, `GET /signup`: returned HTTP `200` with `strict-transport-security`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `content-security-policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`, `referrer-policy: strict-origin-when-cross-origin`, and `permissions-policy: camera=(), microphone=(), geolocation=()`.
- `GET /login`: serialized props confirmed `"demoAccounts":"$undefined","demoPassword":"$undefined"` (no demo login buttons or credentials exposed).
- `GET /api/health`: returned HTTP `200` `{"status":"ok","db":"connected"}`.
- Unauthenticated `GET` to `/api/exports/occupancy?format=csv`, `/api/imports/template`, `/api/documents/nonexistent`, and `/api/invoices/nonexistent/pdf`: all returned HTTP `401`.

## Remaining Environmental Notes & Limitations

- Authenticated mutating flows on live production (`hostelflow_prod`) are not executed by automated test suites or read-only live checks to keep production data clean.
- Vercel production intentionally runs with `REQUIRE_EMAIL_VERIFICATION="false"`, `ENABLE_DEMO_LOGIN="false"`, and no `RESEND_API_KEY`, so signup/login do not depend on Resend and unverified status does not block access unless explicitly turned on.
- Protected `(dashboard)` and `(resident)` routes use Next.js 16 Partial Prerendering (`<Suspense>` layout guards) so unauthenticated `curl` requests receive HTTP `200` containing only the static loading fallback (`"Loading workspace..."`) + embedded `NEXT_REDIRECT;replace;/login` instruction and zero private data, while API routes (`/api/*`) return HTTP `401`.
