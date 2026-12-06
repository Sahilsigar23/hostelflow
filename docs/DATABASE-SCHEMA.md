# Database schema

## Current schema

`prisma/schema.prisma` defines **35 models** and **18 enums** for the PostgreSQL datasource (`DATABASE_URL` pooled + `DIRECT_URL` direct). A local initial migration exists at `prisma/migrations/20261206124000_init/migration.sql`, and it has **not** been applied to Neon yet.

### Implemented Prisma models (35) and enums (18)

- **Identity & Tenancy (10):** `User`, `Account`, `Session`, `VerificationToken`, `Organization`, `Membership`, `Property`, `PropertyAssignment`, `Invitation`, `InvitationProperty`
- **Inventory (5):** `Building`, `Floor`, `RoomType`, `Room`, `Bed`
- **Residents & Stays (5):** `Resident`, `EmergencyContact`, `ResidentDocument`, `BedAllocation`, `CheckIn`
- **Money & Settlement (10):** `Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `LedgerEntry`, `SecurityDeposit`, `Checkout`, `DepositDeduction`, `Refund`, `Expense`
- **Operations & Audit (5):** `Ticket`, `TicketEvent`, `Announcement`, `Notification`, `AuditLog`
- **Enums (18):** `AccommodationMode`, `PlanTier`, `StaffRole`, `MembershipStatus`, `BedStatus`, `ResidentStatus`, `AgreementStatus`, `DocumentVerification`, `AllocationStatus`, `InvoiceStatus`, `InvoiceLineKind`, `PaymentStatus`, `PaymentMethod`, `LedgerEntryType`, `CheckoutStatus`, `RefundStatus`, `TicketStatus`, `TicketPriority`

Money columns use PostgreSQL `NUMERIC(14,2)` through Prisma `Decimal`.

## Current Neon database state (read-only inspection)

On 6 December 2026, read-only inspection of the configured Neon database (`neondb`) showed:

- `_prisma_migrations` contains one applied migration: `20261206091232_init` (not present locally in `prisma/migrations/`).
- `public` schema contains **27 tables** from that earlier schema (`Account`, `Allocation`, `Announcement`, `AuditLog`, `Bed`, `BillingCycle`, `Building`, `Checkout`, `Deposit`, `Document`, `Expense`, `Floor`, `Invoice`, `InvoiceItem`, `LedgerEntry`, `MaintenanceRequest`, `Organization`, `Payment`, `Property`, `Refund`, `Resident`, `Room`, `Session`, `Staff`, `User`, `VerificationToken`, `_prisma_migrations`) with existing rows (including 2 organizations, 2 properties, 4 users, 4 staff, 5 beds, 3 residents, 3 allocations, 3 invoices, 1 payment, 3 deposits, 3 ledger entries, 3 maintenance requests, 2 announcements, 2 expenses).

### Safe reconciliation strategy (no destructive action without approval)

Do **not** drop, reset, or overwrite `neondb`'s existing `public` schema or `_prisma_migrations` history. Recommended options before Phase 2 migrations:

1. **(Recommended) Dedicated Neon branch or new database** (e.g., a new database `hostelflow_app` on the same Neon project, or a separate PostgreSQL schema `?schema=hostelflow` in `DATABASE_URL`/`DIRECT_URL`), leaving `neondb` `public` untouched and recoverable.
2. **Or explicit backup + migration**: export a SQL dump of `neondb`, review whether any rows need mapping, and only then apply a clean baseline migration after explicit user approval.

`prisma/seed.ts` is still a Phase 1 no-op and does not open a database connection.

## Planned Phase 2 refinements & constraints

- **Occupancy source of truth:** `BedAllocation` (`RESERVED` / `ACTIVE`) is the canonical source of truth for occupied and reserved states. `Bed.status` (`MAINTENANCE`) independently controls physical blocking; sellable availability computes `VACANT` beds with no active/reserved `BedAllocation` and not in `MAINTENANCE`.
- **Database-level allocation uniqueness:** Add PostgreSQL partial unique indexes on `"BedAllocation"` for `"bedId"` and `"residentId"` `WHERE "status" IN ('RESERVED', 'ACTIVE')` in the Phase 2 migration.
- **Invoice & payment idempotency:** Unique `(residentId, periodStart)` on `Invoice`; unique `(organizationId, idempotencyKey)` on `Payment`; unique `idempotencyKey` on `Refund`; refund amount checked against refundable balance inside the same transaction.
- **Tenant & property isolation:** `organizationId` on tenant-owned tables (`Expense` to gain `organizationId` / optional `createdById`; `Ticket` to gain optional `roomId` / `bedId`; `Notification` to gain optional `dedupeKey`).
- **Immutability & soft archival:** `archivedAt` instead of hard deletes for organizations, properties, rooms, and beds; append-only `LedgerEntry`, `TicketEvent`, and `AuditLog` rows.
