# Database schema

## Current schema

`prisma/schema.prisma` defines **40 models** and **20 enums** for the PostgreSQL datasource (`DATABASE_URL` pooled + `DIRECT_URL` direct).

Six migrations exist in `prisma/migrations/` and are tracked cleanly in `_prisma_migrations`:

1. `20261206124000_init` — initial core multi-tenant tables, enums, indexes, and foreign keys.
2. `20261206184000_phase2_refinements_and_constraints` — `Expense.organizationId`/`createdById`, `Ticket.roomId`/`bedId`, `Notification.dedupeKey`, and PostgreSQL partial unique indexes `BedAllocation_active_bed_unique` and `BedAllocation_active_resident_unique` (`WHERE "status" IN ('RESERVED', 'ACTIVE')`).
3. `20261208120000_auth_security_and_verification` — `User.failedLoginAttempts`/`lockedUntil`, `AuthRateLimit`, and `EmailVerificationToken` (`tokenHash` unique, `expiresAt`, `consumedAt`).
4. `20261208130000_checkout_governance_and_invoice_seq` — checkout maker-checker attribution (`requestedById`, `approvedById`, `approvedAt`, `settledById`, `unpaidDuesNetted`), `DepositDeduction.createdById`, and atomic `InvoiceSequence` table.
5. `20261208140000_late_fees_and_invoice_due_date` — `LateFeeType` enum, `Property` late-fee rules (`lateFeeType`, `lateFeeGraceDays`, `lateFeeValue`, `lateFeeCap`), `Invoice.dueDate` backfill, and `InvoiceLine.dedupeKey` unique index.
6. `20261208150000_private_documents_and_bulk_imports` — `ResidentDocument` binary metadata, private `ResidentDocumentBlob` (`BYTEA`), `BulkImportStatus` enum, `BulkImportBatch`, and `LedgerEntry.idempotencyKey`.

## Neon database isolation

- **`neondb` (legacy/external)**: Left completely untouched since initial read-only inspection (contains an unrelated legacy `20261206091232_init` schema with 27 tables).
- **`hostelflow_dev` (local development)**: Configured via `.env` for local app execution and seeding.
- **`hostelflow_test` (isolated test DB)**: Configured via `.env.test` and `scripts/run-with-test-env.mjs` for Vitest integration suites (`npm run test:integration`) and Playwright E2E runs (`npm run test:e2e`).
- **`hostelflow_prod` (production)**: Isolated production database targeted by Vercel Production (`DATABASE_URL` / `DIRECT_URL`) with all 6 migrations applied.

`prisma/seed.ts` (`npm run db:seed` via `jiti`) is idempotent and seeds 1 organization (`Aarav Residency`), 2 properties (`Koramangala Boys PG`, `Indiranagar Studio Hostel`), buildings/floors/rooms/beds, 5 role accounts, allocations, invoices, payments, ledger entries, deposits, expenses, tickets, announcements, and audit logs using `SEED_DEMO_PASSWORD` in non-production environments.

## Implemented Prisma models (40) and enums (20)

- **Identity, Security & Tenancy (12)**: `User`, `AuthRateLimit`, `EmailVerificationToken`, `Account`, `Session`, `VerificationToken`, `Organization`, `Membership`, `Property`, `PropertyAssignment`, `Invitation`, `InvitationProperty`
- **Inventory (5)**: `Building`, `Floor`, `RoomType`, `Room`, `Bed`
- **Residents, Documents & Imports (5)**: `Resident`, `EmergencyContact`, `ResidentDocument`, `ResidentDocumentBlob`, `BulkImportBatch`
- **Stays & Allocations (2)**: `BedAllocation`, `CheckIn`
- **Billing, Payments, Ledger & Checkout (11)**: `Invoice`, `InvoiceSequence`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `LedgerEntry`, `SecurityDeposit`, `Checkout`, `DepositDeduction`, `Refund`, `Expense`
- **Operations & Audit (5)**: `Ticket`, `TicketEvent`, `Announcement`, `Notification`, `AuditLog`
- **Enums (20)**: `AccommodationMode`, `PlanTier`, `StaffRole`, `MembershipStatus`, `BedStatus`, `ResidentStatus`, `AgreementStatus`, `DocumentVerification`, `AllocationStatus`, `InvoiceStatus`, `InvoiceLineKind`, `PaymentStatus`, `PaymentMethod`, `LedgerEntryType`, `CheckoutStatus`, `RefundStatus`, `TicketStatus`, `TicketPriority`, `LateFeeType`, `BulkImportStatus`

## Implemented Schema & Integrity Constraints

- **Money precision**: Monetary columns use PostgreSQL `NUMERIC(14,2)` (`Decimal(14,2)` in Prisma) paired with `decimal.js` `ROUND_HALF_UP` arithmetic.
- **Occupancy source of truth & partial unique indexes**: `BedAllocation` (`RESERVED` / `ACTIVE`) is canonical for bed occupancy. `BedAllocation_active_bed_unique` and `BedAllocation_active_resident_unique` enforce at most one open allocation per bed and per resident inside PostgreSQL; `Bed.status = MAINTENANCE` blocks allocation and transfer independently.
- **Idempotency & uniqueness**: Unique `(residentId, periodStart)` and `(organizationId, number)` on `Invoice`; unique `(organizationId, periodKey)` on `InvoiceSequence`; unique `(invoiceId, dedupeKey)` on `InvoiceLine`; unique `(organizationId, idempotencyKey)` on `Payment` and `LedgerEntry`; unique `idempotencyKey` on `Refund`; unique `(userId, dedupeKey)` on `Notification`.
- **Private documents**: Binary uploads live in `ResidentDocumentBlob` (`BYTEA`) with metadata (`fileName`, `mimeType`, `byteSize`, `sha256`, `uploadedByUserId`) on `ResidentDocument`, max 4 MB, served strictly through RBAC/tenant-authorized routes with no public URLs.
- **Archival & audit trail**: `archivedAt` soft-archival on `Organization`, `Property`, `Room`, and `Bed`; append-only `LedgerEntry`, `TicketEvent`, and `AuditLog` history.
