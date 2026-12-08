# System architecture

Phase 1 creates the folders and tooling. Business modules are empty. No route is protected because there is no session yet.

## Runtime

- Next.js App Router. Server Components by default.
- Mutations will use Server Actions that call `src/modules`. UI components will not own transactions.
- PostgreSQL on Neon. Prisma 6. `NUMERIC(14,2)` and `decimal.js` for money, starting in the billing phase. No JavaScript floats for money.
- Auth.js 5 (`next-auth@5.0.0-beta.32`, `@auth/core@0.41.3`) and `@auth/prisma-adapter@2.11.3` are installed only. **Verified compatibility finding:** in `@auth/core@0.41.3` (`lib/actions/callback/index.js` lines 227–278), the `Credentials` provider branch always encodes a JWT cookie and never calls `adapter.createSession()`, whereas `strategy: "database"` (`lib/actions/session.js` lines 65–120) validates cookies solely via `adapter.getSessionAndUser()`. Therefore, `Credentials` + `strategy: "database"` is unsupported out of the box.
- **Recommended authentication architecture (Phase 2):** configure Auth.js with `Credentials` + `session: { strategy: "jwt" }`, store `userId` and `sessionVersion` inside the encrypted Auth.js JWT token, and verify `User.sessionVersion` and active `Membership.status` against PostgreSQL on every protected Server Component, Server Action, and Route Handler (`requireUser()`, `requireStaffContext()`, `requireResidentContext()`). Revoking staff access or invalidating sessions increments `User.sessionVersion` in PostgreSQL, immediately rejecting existing tokens on the next server request.
- `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true` (Next.js 16); authenticated routes reading cookies/session will wrap dynamic reads in `Suspense` (or adjust config if incompatible with auth redirects).

## Tenancy (Phase 2 onward)

Every tenant table will carry `organizationId`. Property-scoped rows will also carry `propertyId`. A server helper will load the membership and reject a missing or revoked one. Client-supplied organization, property, and resident ids are filters after that check.

Resident logins will resolve to one resident row inside the caller's organization. A resident action will ignore any other resident id.

## Money and allocation (Phase 2 onward)

- Allocation and transfer lock the bed rows in one transaction. A partial unique index will allow only one open allocation per bed.
- Invoice generation will use a unique key of resident plus billing period.
- Payments will require an idempotency key.
- Ledger rows are insert-only. Corrections are new rows.
- Refunds compare the amount with the refundable balance inside the same transaction.
- Deposits are liabilities, not revenue.

## Folder map

```
src/app/(auth)          login and signup, Phase 2
src/app/(dashboard)     owner, administrator, accountant, maintenance
src/app/(resident)      resident portal
src/app/actions         thin server actions
src/components/ui       shadcn
src/components/layout   shell, Phase 2
src/modules/*           business rules
src/lib/auth            session helpers, Phase 2
src/lib/db              Prisma client, Phase 2
src/lib/permissions     server authorization, Phase 2
prisma/schema.prisma    Core schema + private documents, bulk imports, late fees, and auth hardening
```

## Phase 1 decisions

- Prisma 6.19, not Prisma 7. Prisma 7 requires Node `^20.19 || ^22.12 || >=24`. This environment is Node 20.12.0. Prisma 6 supports Node 18.18 and keeps the classic schema URL.
- Auth.js is the beta 5.0.0-beta.32 release. `next-auth@5` is not a published tag. `npm view next-auth dist-tags` shows `latest` as 4.24.15 and `beta` as 5.0.0-beta.32.
- shadcn `base-nova` is initialized with the button primitive. The home page does not render a button, because a button with no action would be a dead control.
- Vitest 3, not Vitest 5. The Next.js Vitest guide says Vitest 5 and jsdom 31 need Node 24.15 or later. Unit tests use the Node environment, so jsdom is not installed. `vite-tsconfig-paths` v6 is ESM-only and Vitest 3 loads its config with `require`, so the Vitest config sets the `@` alias itself and that package is not installed.
- Private document binary files are stored in PostgreSQL (`ResidentDocumentBlob`) with server-side RBAC/tenant authorization; no external object store or SMS/WhatsApp client is used.
