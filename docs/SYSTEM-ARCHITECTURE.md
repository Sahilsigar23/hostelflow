# System architecture

## Runtime & Stack

- **Next.js 16 App Router (`next@16.5.0`)**: React 19 Server Components by default; `cacheComponents: true` and `partialPrefetching: true` enabled in `next.config.ts` with authenticated subtrees wrapped in `<Suspense>` inside `(dashboard)` and `(resident)` layouts and `connection()` in `getAuthenticatedUser()`.
- **HTTP Security Headers (`next.config.ts`)**: Configured globally on `/(.*)` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`. Production routes behind Vercel also receive platform HSTS headers.
- **Server Mutations**: App Router Server Actions (`src/app/actions/*`) and typed Route Handlers (`src/app/api/*`) validate inputs with Zod schemas and delegate business logic and PostgreSQL transactions to `src/modules/*`. Client components invoke `router.refresh()` when refreshing revalidated Server Component data after manual `startTransition` action calls, and navigation shells (`DashboardShell`, `ResidentShell`) set `prefetch={false}` to avoid eager background RSC bursts on initial sign-in.
- **Database**: PostgreSQL on Neon with Prisma 6 (`@prisma/client@6.19.3`). Monetary columns use `NUMERIC(14,2)` and `decimal.js` (`ROUND_HALF_UP`); JavaScript floats are avoided for financial calculations.

## Authentication, Sessions & Security

- **Auth.js v5 (`next-auth@5.0.0-beta.32`, `@auth/core@0.41.3`)**: Uses `Credentials` + `session: { strategy: "jwt" }`. (`@auth/core` encodes JWT cookies for `Credentials` without calling database session adapters, so server-side session revocation uses `User.sessionVersion` checked in PostgreSQL.)
- **Passwords**: Node built-in `crypto.scrypt` (`N=16384, r=8, p=1`) with per-password random 16-byte salts verified via `crypto.timingSafeEqual` (`src/lib/auth/password.ts`).
- **Rate Limiting & Lockout**: `Credentials.authorize` enforces proxy-aware IP throttling (`AuthRateLimit` atomic `INSERT ... ON CONFLICT DO UPDATE`), per-email/IP failure tracking, and progressive user lockouts (`User.failedLoginAttempts`, `User.lockedUntil` for 60s / 300s / 900s) before password verification (`src/modules/auth/rate-limit.ts`).
- **Optional Email Verification**: Token issuance (`EmailVerificationToken` storing SHA-256 `tokenHash`, 24-hour expiry, single-use `consumedAt`) and Resend HTTP API dispatch (`src/lib/email/mailer.ts`) are implemented. Enforcement is gated via `isEmailVerificationRequired()` (`REQUIRE_EMAIL_VERIFICATION="true"` and, in production, active `RESEND_API_KEY`) so signup/login stay non-blocking when `REQUIRE_EMAIL_VERIFICATION="false"`.
- **Demo Login Guard & Hydration Readiness**: `resolveDemoLoginConfig()` (`src/lib/auth/demo-config.ts`) disables quick-fill demo shortcuts unconditionally whenever `NODE_ENV === "production"` or `ENABLE_DEMO_LOGIN !== "true"`. `LoginForm` tracks client hydration with `useSyncExternalStore` (`data-hydrated`) and keeps interactive buttons disabled until hydrated.
- **Per-Request Session & Scope Memoization**: Every Server Component page, Server Action, and Route Handler resolves `getAuthenticatedUser()`, `resolveStaffContextForUser()`, or `resolveResidentContextForUser()` against PostgreSQL (`User.sessionVersion`, `Membership.status`, `PropertyAssignment`, `Resident.userId`). Next.js server wrappers in `src/lib/permissions/index.ts` wrap the base lookup with React `cache()` so nested layout + page renders share one DB verification pass per request, while `src/lib/permissions/guards.ts` stays uncached for direct integration testing.

## Multi-Tenancy, Operations & Financial Architecture

- **Tenant & Property Scoping**: Staff queries filter by `organizationId` and `allowedPropertyIds` (`OWNER` spans all non-archived organization properties; `ADMINISTRATOR`, `ACCOUNTANT`, `MAINTENANCE` require `PropertyAssignment`). `StaffCapability` separates `checkout:request` (`OWNER`, `ADMINISTRATOR`, `ACCOUNTANT`) from `checkout:approve` (`OWNER`, `ACCOUNTANT` only). Resident portal calls resolve a single linked `Resident` row for the authenticated user and ignore client-supplied resident IDs.
- **Allocation & Occupancy**: Bed allocation, check-in, and transfer run inside PostgreSQL transactions using `SELECT ... FOR UPDATE` row locks (sorted deterministically on transfers) backed by partial unique indexes on `BedAllocation`. Maintenance beds (`BedStatus.MAINTENANCE`) are excluded from sellable vacancy.
- **Billing, Late Fees & Checkout Settlement**: Monthly billing is idempotent on `(residentId, periodStart)`, allocates numbers atomically via `InvoiceSequence` `ON CONFLICT ... DO UPDATE`, persists `dueDate`, supports non-compounding `FIXED`/`PERCENTAGE` late fees (`dedupeKey = LATE_FEE`), renders WinAnsi-safe PDF invoices (`pdf-lib`), enforces maker-checker approval separation on checkouts, and nets open dues before capping refunds. Ledger entries (`LedgerEntry`) are append-only, separating revenue from `SecurityDeposit` liabilities.
- **Private Documents & Bulk CSV Imports**: Uploaded files (`PDF`/`JPG`/`PNG`/`WEBP`) and bulk CSV imports share a 4 MB ceiling (`src/lib/files/limits.ts`) compatible with Vercel's serverless body limits. Document binaries live in `ResidentDocumentBlob` and stream via `/api/documents/[id]` with magic-byte validation and `Cache-Control: private, no-store`. Exports generate formula-safe CSV, Excel (`.xlsx` via `exceljs`), and landscape A4 PDFs (`/api/exports/[type]`).

## Folder Map

```text
src/app/(auth)          login, signup, verify-email, invite/[token]
src/app/(dashboard)     owner, administrator, accountant, maintenance workspace routes
src/app/(resident)      resident self-service portal routes
src/app/actions         thin authenticated & Zod-validated Server Actions
src/app/api             Auth.js, health, private documents, PDF invoices, CSV/XLSX/PDF exports
src/components          shadcn/ui primitives, shells, charts, forms, and interactive views
src/modules/*           transactional domain services (auth, org, properties, rooms, residents, allocations, billing, payments, ledger, checkout, expenses, maintenance, notifications, portal, imports, reports)
src/lib                 db, auth config/policy/mailer, permissions/guards/capabilities, money, csv, pdf, exports, file validation/limits, validations
prisma                  schema.prisma (40 models, 20 enums), 6 migrations, idempotent seed.ts
tests                   unit (Vitest), integration (Vitest vs hostelflow_test), e2e (Playwright + helpers/auth.ts vs hostelflow_test)
```
