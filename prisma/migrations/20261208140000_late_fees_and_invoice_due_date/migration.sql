-- CreateEnum
CREATE TYPE "LateFeeType" AS ENUM ('NONE', 'FIXED', 'PERCENTAGE');

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "dueDate" DATE;

-- AlterTable
ALTER TABLE "InvoiceLine" ADD COLUMN     "dedupeKey" TEXT;

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "lateFeeCap" DECIMAL(14,2),
ADD COLUMN     "lateFeeGraceDays" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "lateFeeType" "LateFeeType" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "lateFeeValue" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLine_invoiceId_dedupeKey_key" ON "InvoiceLine"("invoiceId", "dedupeKey");

-- Backfill dueDate safely for existing invoices from periodStart and property billingDay
UPDATE "Invoice" AS i
SET "dueDate" = make_date(
  EXTRACT(YEAR FROM i."periodStart")::int,
  EXTRACT(MONTH FROM i."periodStart")::int,
  LEAST(
    p."billingDay",
    EXTRACT(DAY FROM (date_trunc('month', i."periodStart") + interval '1 month - 1 day'))::int
  )
)
FROM "Property" AS p
WHERE i."propertyId" = p."id"
  AND i."dueDate" IS NULL;
