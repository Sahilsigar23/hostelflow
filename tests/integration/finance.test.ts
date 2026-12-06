import {
  AllocationStatus,
  BedStatus,
  CheckoutStatus,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
} from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import { allocateOrReserveBed } from "@/modules/allocations/service";
import { generateMonthlyInvoices } from "@/modules/billing/service";
import {
  addDepositDeduction,
  initiateCheckoutNotice,
  settleCheckoutAndRefund,
} from "@/modules/checkout/service";
import { createExpense } from "@/modules/expenses/service";
import { getResidentLedgerForStaff } from "@/modules/ledger/service";
import {
  recordPayment,
  recordSecurityDeposit,
  updatePaymentStatus,
} from "@/modules/payments/service";
import { createResidentWithOnboarding } from "@/modules/residents/service";

const createdResidentIds: string[] = [];
const createdBedIds: string[] = [];
const createdExpenseIds: string[] = [];

afterAll(async () => {
  // Clean any cycle invoices generated for April 2028 on Koramangala seeded residents
  const apr2028Start = new Date(Date.UTC(2028, 3, 1));
  const testCycleInvoices = await db.invoice.findMany({
    where: {
      propertyId: "prop_koramangala",
      periodStart: apr2028Start,
    },
    select: { id: true },
  });
  const testCycleIds = testCycleInvoices.map((i) => i.id);
  if (testCycleIds.length > 0) {
    await db.ledgerEntry.deleteMany({
      where: { invoiceId: { in: testCycleIds } },
    });
    await db.invoiceLine.deleteMany({
      where: { invoiceId: { in: testCycleIds } },
    });
    await db.invoice.deleteMany({
      where: { id: { in: testCycleIds } },
    });
  }
  if (createdExpenseIds.length > 0) {
    await db.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
  }
  if (createdResidentIds.length > 0) {
    await db.ledgerEntry.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.paymentAllocation.deleteMany({
      where: { payment: { residentId: { in: createdResidentIds } } },
    });
    await db.payment.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.invoiceLine.deleteMany({
      where: { invoice: { residentId: { in: createdResidentIds } } },
    });
    await db.invoice.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.refund.deleteMany({
      where: { checkout: { residentId: { in: createdResidentIds } } },
    });
    await db.depositDeduction.deleteMany({
      where: { checkout: { residentId: { in: createdResidentIds } } },
    });
    await db.checkout.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.securityDeposit.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.bedAllocation.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.resident.deleteMany({
      where: { id: { in: createdResidentIds } },
    });
  }
  if (createdBedIds.length > 0) {
    await db.bed.deleteMany({ where: { id: { in: createdBedIds } } });
  }
  await db.$disconnect();
});

async function getCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveStaffContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

describe("Phase 6 integration tests: billing, payments, deposits, checkout, and RBAC", () => {
  test("RBAC denies finance mutations for MAINTENANCE and cross-property finance for scoped ADMINISTRATOR", async () => {
    const maintCtx = await getCtx("maintenance@aaravresidency.in");
    const adminCtx = await getCtx("admin@aaravresidency.in");

    await expect(
      generateMonthlyInvoices(maintCtx, {
        propertyId: "prop_koramangala",
        year: 2027,
        month: 1,
      }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      createExpense(maintCtx, {
        propertyId: "prop_koramangala",
        category: "Utilities",
        vendor: "Test Vendor",
        amount: "100.00",
        spentOn: "2026-12-06",
      }),
    ).rejects.toThrow(ForbiddenError);

    // Admin is only assigned to Koramangala, so Indiranagar is forbidden
    await expect(
      generateMonthlyInvoices(adminCtx, {
        propertyId: "prop_indiranagar",
        year: 2027,
        month: 1,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("End-to-end proration billing, idempotent payments, deposit separation, capped refund, and exit release", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const accountantCtx = await getCtx("accountant@aaravresidency.in");

    const room = await db.room.findFirstOrThrow({
      where: { propertyId: "prop_koramangala" },
      select: { id: true },
    });

    const testBed = await db.bed.create({
      data: {
        propertyId: "prop_koramangala",
        roomId: room.id,
        code: `FIN-${Date.now().toString().slice(-4)}`,
        monthlyRent: "12000.00",
        status: BedStatus.VACANT,
      },
    });
    createdBedIds.push(testBed.id);

    const resident = await createResidentWithOnboarding(ownerCtx, {
      propertyId: "prop_koramangala",
      firstName: "Finance",
      lastName: "Tester",
      email: `fin-test-${Date.now()}@example.in`,
      phone: "+91-9811112233",
      agreementStatus: "SIGNED",
      emergencyName: "Parent Tester",
      emergencyPhone: "+91-9811112244",
      emergencyRelationship: "Parent",
    });
    createdResidentIds.push(resident.id);

    // Allocate mid-month in a clean future month (April 2028, 30 days)
    await allocateOrReserveBed(ownerCtx, {
      residentId: resident.id,
      bedId: testBed.id,
      startDate: "2028-04-16",
      monthlyRent: "12000.00",
      immediateCheckIn: true,
      rulesAcknowledged: true,
    });

    // Generate billing cycle twice -> second run must skip already-billed resident
    const firstCycle = await generateMonthlyInvoices(accountantCtx, {
      propertyId: "prop_koramangala",
      year: 2028,
      month: 4,
    });
    expect(firstCycle.createdCount).toBeGreaterThanOrEqual(1);

    const secondCycle = await generateMonthlyInvoices(accountantCtx, {
      propertyId: "prop_koramangala",
      year: 2028,
      month: 4,
    });
    expect(secondCycle.createdCount).toBe(0);

    const invoice = await db.invoice.findFirstOrThrow({
      where: {
        residentId: resident.id,
        periodStart: new Date(Date.UTC(2028, 3, 1)),
      },
    });
    // April 16–30 is 15 of 30 days -> half of 12000 = 6000.00
    expect(invoice.total.toString()).toBe("6000");

    // Record PENDING payment -> invoice remains ISSUED
    const pendingRes = await recordPayment(accountantCtx, {
      residentId: resident.id,
      amount: "2500.00",
      method: PaymentMethod.UPI,
      status: PaymentStatus.PENDING,
      idempotencyKey: `pending-${resident.id}`,
      invoiceId: invoice.id,
    });
    expect(pendingRes.idempotentReplay).toBe(false);

    const afterPendingInv = await db.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    });
    expect(afterPendingInv.status).toBe(InvoiceStatus.ISSUED);

    // Confirm PENDING payment -> invoice transitions to PARTIALLY_PAID
    await updatePaymentStatus(accountantCtx, {
      paymentId: pendingRes.payment.id,
      status: PaymentStatus.CONFIRMED,
      invoiceId: invoice.id,
    });
    const afterConfirmInv = await db.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    });
    expect(afterConfirmInv.status).toBe(InvoiceStatus.PARTIALLY_PAID);

    // Idempotent duplicate confirmed payment -> second call replays without double-posting
    const key2 = `confirm-${resident.id}`;
    const p2 = await recordPayment(accountantCtx, {
      residentId: resident.id,
      amount: "3500.00",
      method: PaymentMethod.BANK,
      status: PaymentStatus.CONFIRMED,
      idempotencyKey: key2,
      invoiceId: invoice.id,
    });
    expect(p2.idempotentReplay).toBe(false);

    const p2Replay = await recordPayment(accountantCtx, {
      residentId: resident.id,
      amount: "3500.00",
      method: PaymentMethod.BANK,
      status: PaymentStatus.CONFIRMED,
      idempotencyKey: key2,
      invoiceId: invoice.id,
    });
    expect(p2Replay.idempotentReplay).toBe(true);
    expect(p2Replay.payment.id).toBe(p2.payment.id);

    const paidInv = await db.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    });
    expect(paidInv.status).toBe(InvoiceStatus.PAID);

    // Record security deposit and verify separation in ledger
    await recordSecurityDeposit(accountantCtx, {
      residentId: resident.id,
      amount: "10000.00",
      receivedOn: "2028-04-16",
    });

    const ledger = await getResidentLedgerForStaff(accountantCtx, resident.id);
    expect(ledger.summary.rentBalanceDue).toBe("0.00");
    expect(ledger.summary.depositHeld).toBe("10000.00");
    expect(ledger.summary.refundableDepositBalance).toBe("10000.00");

    // Checkout notice + deduction + excessive refund rejection + valid settlement
    const checkout = await initiateCheckoutNotice(accountantCtx, {
      residentId: resident.id,
      noticeDate: "2028-04-20",
    });
    expect(checkout.status).toBe(CheckoutStatus.NOTICE);

    await addDepositDeduction(accountantCtx, {
      checkoutId: checkout.id,
      amount: "1500.00",
      reason: "Painting and lock replacement",
    });

    // Refundable balance is 8500.00 -> 9000.00 must reject
    await expect(
      settleCheckoutAndRefund(accountantCtx, {
        checkoutId: checkout.id,
        refundAmount: "9000.00",
        idempotencyKey: `bad-refund-${checkout.id}`,
        confirmPhysicalExit: true,
      }),
    ).rejects.toThrow();

    // Valid settlement releases bed allocation and marks resident CHECKED_OUT
    const settled = await settleCheckoutAndRefund(accountantCtx, {
      checkoutId: checkout.id,
      refundAmount: "8500.00",
      idempotencyKey: `good-refund-${checkout.id}`,
      confirmPhysicalExit: true,
    });
    expect(settled.idempotentReplay).toBe(false);

    const activeAllocsAfter = await db.bedAllocation.count({
      where: {
        residentId: resident.id,
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
      },
    });
    expect(activeAllocsAfter).toBe(0);

    // Log operating expense
    const expense = await createExpense(accountantCtx, {
      propertyId: "prop_koramangala",
      category: "Utilities",
      vendor: "BESCOM",
      amount: "3250.00",
      spentOn: "2026-12-06",
      note: "Integration test utility bill",
    });
    createdExpenseIds.push(expense.id);
  });
});
