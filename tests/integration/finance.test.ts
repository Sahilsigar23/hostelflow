import {
  AllocationStatus,
  BedStatus,
  CheckoutStatus,
  InvoiceLineKind,
  InvoiceStatus,
  LateFeeType,
  PaymentMethod,
  PaymentStatus,
} from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import { buildInvoicePdfBuffer } from "@/lib/pdf/invoice-pdf";
import { allocateOrReserveBed } from "@/modules/allocations/service";
import {
  addInvoiceLineAdjustment,
  applyLateFeesForProperty,
  generateMonthlyInvoices,
  getScopedInvoiceDetail,
} from "@/modules/billing/service";
import { getResidentInvoiceForPortal } from "@/modules/portal/service";
import {
  addDepositDeduction,
  approveCheckoutSettlement,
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
  const jun2028Start = new Date(Date.UTC(2028, 5, 1));
  const testCycleInvoices = await db.invoice.findMany({
    where: {
      OR: [
        { propertyId: "prop_koramangala", periodStart: apr2028Start },
        { periodStart: jun2028Start },
      ],
    },
    select: { id: true },
  });
  await db.invoiceSequence.deleteMany({
    where: { periodKey: { in: ["2028-04", "2028-06"] } },
  });
  const testCycleIds = testCycleInvoices.map((i) => i.id);
  if (testCycleIds.length > 0) {
    await db.paymentAllocation.deleteMany({
      where: { invoiceId: { in: testCycleIds } },
    });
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

    // Checkout notice + deduction + state/maker-checker guards + valid settlement
    const adminCtx = await getCtx("admin@aaravresidency.in");
    const checkout = await initiateCheckoutNotice(accountantCtx, {
      residentId: resident.id,
      noticeDate: "2028-04-20",
    });
    expect(checkout.status).toBe(CheckoutStatus.NOTICE);

    await addDepositDeduction(adminCtx, {
      checkoutId: checkout.id,
      amount: "1500.00",
      reason: "Painting and lock replacement",
    });

    // Cannot settle directly before APPROVED state
    await expect(
      settleCheckoutAndRefund(ownerCtx, {
        checkoutId: checkout.id,
        refundAmount: "8500.00",
        idempotencyKey: `unapproved-refund-${checkout.id}`,
        confirmPhysicalExit: true,
      }),
    ).rejects.toThrow();

    // Requester (accountantCtx) and deduction creator (adminCtx) cannot approve
    await expect(
      approveCheckoutSettlement(accountantCtx, checkout.id),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      approveCheckoutSettlement(adminCtx, checkout.id),
    ).rejects.toThrow(ForbiddenError);

    // Different authorized user (ownerCtx) approves
    const approved = await approveCheckoutSettlement(ownerCtx, checkout.id);
    expect(approved.status).toBe(CheckoutStatus.APPROVED);

    // Refundable balance is 8500.00 -> 9000.00 must reject
    await expect(
      settleCheckoutAndRefund(ownerCtx, {
        checkoutId: checkout.id,
        refundAmount: "9000.00",
        idempotencyKey: `bad-refund-${checkout.id}`,
        confirmPhysicalExit: true,
      }),
    ).rejects.toThrow();

    // Valid settlement releases bed allocation and marks resident CHECKED_OUT
    const refundKey = `good-refund-${checkout.id}`;
    const settled = await settleCheckoutAndRefund(ownerCtx, {
      checkoutId: checkout.id,
      refundAmount: "8500.00",
      idempotencyKey: refundKey,
      confirmPhysicalExit: true,
    });
    expect(settled.idempotentReplay).toBe(false);

    // Idempotent replay succeeds with same refund, while settling CLOSED again with new key fails
    const replaySettled = await settleCheckoutAndRefund(ownerCtx, {
      checkoutId: checkout.id,
      refundAmount: "8500.00",
      idempotencyKey: refundKey,
      confirmPhysicalExit: true,
    });
    expect(replaySettled.idempotentReplay).toBe(true);

    await expect(
      settleCheckoutAndRefund(ownerCtx, {
        checkoutId: checkout.id,
        refundAmount: "0.00",
        idempotencyKey: `double-settle-${checkout.id}`,
        confirmPhysicalExit: true,
      }),
    ).rejects.toThrow();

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
  }, 150000);

  test("Checkout nets unpaid invoice dues against deposit atomically and prevents sequence collisions under concurrent billing", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const adminCtx = await getCtx("admin@aaravresidency.in");
    const accountantCtx = await getCtx("accountant@aaravresidency.in");

    const kRoom = await db.room.findFirstOrThrow({
      where: { propertyId: "prop_koramangala" },
      select: { id: true },
    });
    const iRoom = await db.room.findFirstOrThrow({
      where: { propertyId: "prop_indiranagar" },
      select: { id: true },
    });

    const [kBed, iBed] = await Promise.all([
      db.bed.create({
        data: {
          propertyId: "prop_koramangala",
          roomId: kRoom.id,
          code: `SEQK-${Date.now().toString().slice(-4)}`,
          monthlyRent: "10000.00",
          status: BedStatus.VACANT,
        },
      }),
      db.bed.create({
        data: {
          propertyId: "prop_indiranagar",
          roomId: iRoom.id,
          code: `SEQI-${Date.now().toString().slice(-4)}`,
          monthlyRent: "12000.00",
          status: BedStatus.VACANT,
        },
      }),
    ]);
    createdBedIds.push(kBed.id, iBed.id);

    const [resK, resI] = await Promise.all([
      createResidentWithOnboarding(ownerCtx, {
        propertyId: "prop_koramangala",
        firstName: "Concurrent",
        lastName: "Kora",
        email: `seq-k-${Date.now()}@example.in`,
        phone: "+91-9800000001",
        agreementStatus: "SIGNED",
        emergencyName: "Parent K",
        emergencyPhone: "+91-9800000002",
        emergencyRelationship: "Parent",
      }),
      createResidentWithOnboarding(ownerCtx, {
        propertyId: "prop_indiranagar",
        firstName: "Concurrent",
        lastName: "Indi",
        email: `seq-i-${Date.now()}@example.in`,
        phone: "+91-9800000003",
        agreementStatus: "SIGNED",
        emergencyName: "Parent I",
        emergencyPhone: "+91-9800000004",
        emergencyRelationship: "Parent",
      }),
    ]);
    createdResidentIds.push(resK.id, resI.id);

    await allocateOrReserveBed(ownerCtx, {
      residentId: resK.id,
      bedId: kBed.id,
      startDate: "2028-06-01",
      monthlyRent: "10000.00",
      immediateCheckIn: true,
      rulesAcknowledged: true,
    });
    await allocateOrReserveBed(ownerCtx, {
      residentId: resI.id,
      bedId: iBed.id,
      startDate: "2028-06-01",
      monthlyRent: "12000.00",
      immediateCheckIn: true,
      rulesAcknowledged: true,
    });

    // Run concurrent monthly billing for both properties in the same org and month
    const [cycleK, cycleI] = await Promise.all([
      generateMonthlyInvoices(ownerCtx, {
        propertyId: "prop_koramangala",
        year: 2028,
        month: 6,
      }),
      generateMonthlyInvoices(accountantCtx, {
        propertyId: "prop_indiranagar",
        year: 2028,
        month: 6,
      }),
    ]);
    expect(cycleK.createdCount).toBeGreaterThanOrEqual(1);
    expect(cycleI.createdCount).toBeGreaterThanOrEqual(1);

    const invK = await db.invoice.findFirstOrThrow({
      where: {
        residentId: resK.id,
        periodStart: new Date(Date.UTC(2028, 5, 1)),
      },
    });
    const invI = await db.invoice.findFirstOrThrow({
      where: {
        residentId: resI.id,
        periodStart: new Date(Date.UTC(2028, 5, 1)),
      },
    });
    expect(invK.number).not.toBe(invI.number);

    // Deposit 15,000 against unpaid invoice of 10,000 + manual deduction 1,500 => net refundable = 3,500
    await recordSecurityDeposit(accountantCtx, {
      residentId: resK.id,
      amount: "15000.00",
      receivedOn: "2028-06-01",
    });

    const checkout = await initiateCheckoutNotice(adminCtx, {
      residentId: resK.id,
      noticeDate: "2028-06-15",
    });
    await addDepositDeduction(adminCtx, {
      checkoutId: checkout.id,
      amount: "1500.00",
      reason: "Key replacement",
    });
    await approveCheckoutSettlement(accountantCtx, checkout.id);

    // Requesting 4000 (ignores 10000 unpaid dues) must fail
    await expect(
      settleCheckoutAndRefund(accountantCtx, {
        checkoutId: checkout.id,
        refundAmount: "4000.00",
        idempotencyKey: `over-net-${checkout.id}`,
        confirmPhysicalExit: true,
      }),
    ).rejects.toThrow();

    // Settling 3500 nets the 10000 invoice atomically
    const settled = await settleCheckoutAndRefund(accountantCtx, {
      checkoutId: checkout.id,
      refundAmount: "3500.00",
      idempotencyKey: `exact-net-${checkout.id}`,
      confirmPhysicalExit: true,
    });
    expect(settled.refund?.amount.toString()).toBe("3500");

    const updatedInvK = await db.invoice.findUniqueOrThrow({
      where: { id: invK.id },
    });
    expect(updatedInvK.status).toBe(InvoiceStatus.PAID);

    const ledgerAfter = await getResidentLedgerForStaff(accountantCtx, resK.id);
    expect(ledgerAfter.summary.rentBalanceDue).toBe("0.00");
    expect(ledgerAfter.summary.refundableDepositBalance).toBe("0.00");
  }, 150000);

  test("Late fees honor grace period, cap, non-compounding principal, duplicate prevention, and PDF invoice scoping", async () => {
    const ownerBaseCtx = await getCtx("owner@aaravresidency.in");
    const adminCtx = await getCtx("admin@aaravresidency.in");

    const suffix = Date.now().toString().slice(-6);
    const prop = await db.property.create({
      data: {
        organizationId: ownerBaseCtx.organization.id,
        name: `LateFee Test Property ${suffix}`,
        addressLine: "1 Test Lane",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
        billingDay: 5,
        noticePeriodDays: 30,
        defaultDeposit: "10000.00",
        lateFeeType: LateFeeType.PERCENTAGE,
        lateFeeGraceDays: 5,
        lateFeeValue: "10.00",
        lateFeeCap: "700.00",
      },
    });

    let buildingId: string | null = null;
    let residentId: string | null = null;

    try {
      const building = await db.building.create({
        data: { propertyId: prop.id, name: "Block T" },
      });
      buildingId = building.id;
      const floor = await db.floor.create({
        data: { buildingId: building.id, name: "Ground", level: 0 },
      });
      const roomType = await db.roomType.create({
        data: {
          propertyId: prop.id,
          name: "Single Test",
          sharingCount: 1,
        },
      });
      const room = await db.room.create({
        data: {
          propertyId: prop.id,
          floorId: floor.id,
          roomTypeId: roomType.id,
          number: "T-101",
        },
      });
      const testBed = await db.bed.create({
        data: {
          propertyId: prop.id,
          roomId: room.id,
          code: `LTF-${suffix}`,
          monthlyRent: "10000.00",
          status: BedStatus.VACANT,
        },
      });

      const ownerCtx = await getCtx("owner@aaravresidency.in");
      const res = await createResidentWithOnboarding(ownerCtx, {
        propertyId: prop.id,
        firstName: "LateFee",
        lastName: "Tester",
        email: `latefee.${suffix}@test.local`,
        phone: "+91-9111222344",
        agreementStatus: "SIGNED",
        emergencyName: "LateFee Guardian",
        emergencyPhone: "+91-9111222355",
        emergencyRelationship: "Parent",
      });
      residentId = res.id;

      await allocateOrReserveBed(ownerCtx, {
        residentId: res.id,
        bedId: testBed.id,
        startDate: "2028-04-01",
        immediateCheckIn: true,
        rulesAcknowledged: true,
        monthlyRent: "10000.00",
      });

      await generateMonthlyInvoices(ownerCtx, {
        propertyId: prop.id,
        year: 2028,
        month: 4,
      });

      const inv = await db.invoice.findFirstOrThrow({
        where: {
          residentId: res.id,
          periodStart: new Date(Date.UTC(2028, 3, 1)),
        },
      });
      expect(inv.dueDate?.toISOString().slice(0, 10)).toBe("2028-04-05");

      // Add a manual non-late FEE of 1000 so we prove late fee does not compound other FEE lines,
      // and pay 5000 so principal outstanding is 5000 (10% = 500, below 700 cap).
      await addInvoiceLineAdjustment(ownerCtx, {
        invoiceId: inv.id,
        kind: InvoiceLineKind.FEE,
        direction: "DEBIT",
        description: "Key card replacement fee",
        amount: "1000.00",
      });
      await recordPayment(ownerCtx, {
        residentId: res.id,
        amount: "5000.00",
        method: PaymentMethod.UPI,
        status: PaymentStatus.CONFIRMED,
        idempotencyKey: `latefee-pay-${res.id}`,
        invoiceId: inv.id,
      });

      // On 2028-04-10 (due 04-05 + 5d grace = 04-10), grace is NOT yet expired
      const withinGrace = await applyLateFeesForProperty(ownerCtx, {
        propertyId: prop.id,
        asOfDate: "2028-04-10",
      });
      expect(withinGrace.appliedCount).toBe(0);

      // Run concurrently after grace expires (2028-04-11): only 1 late fee line created
      const [run1, run2] = await Promise.all([
        applyLateFeesForProperty(ownerCtx, {
          propertyId: prop.id,
          asOfDate: "2028-04-11",
        }),
        applyLateFeesForProperty(ownerCtx, {
          propertyId: prop.id,
          asOfDate: "2028-04-11",
        }),
      ]);
      expect(run1.appliedCount + run2.appliedCount).toBe(1);

      const feeLines = await db.invoiceLine.findMany({
        where: { invoiceId: inv.id, dedupeKey: "LATE_FEE" },
      });
      expect(feeLines).toHaveLength(1);
      expect(Number(feeLines[0].amount)).toBe(500);

      // Repeat call adds zero additional late fees
      const run3 = await applyLateFeesForProperty(ownerCtx, {
        propertyId: prop.id,
        asOfDate: "2028-04-20",
      });
      expect(run3.appliedCount).toBe(0);

      // PDF generation & tenant/resident scope verification
      await expect(getScopedInvoiceDetail(adminCtx, inv.id)).rejects.toThrow(
        ForbiddenError,
      );
      const detail = await getScopedInvoiceDetail(ownerCtx, inv.id);
      const pdfBytes = await buildInvoicePdfBuffer(detail);
      expect(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");

      // Cross-resident portal invoice lookup denied
      const portalUser = await db.user.findUniqueOrThrow({
        where: { email: "resident1@aaravresidency.in" },
      });
      const portalCtx = await resolveResidentContextForUser({
        id: portalUser.id,
        email: portalUser.email!,
        name: portalUser.name,
        sessionVersion: portalUser.sessionVersion,
      });
      await expect(
        getResidentInvoiceForPortal(portalCtx, inv.id),
      ).rejects.toThrow();
    } finally {
      if (residentId) {
        await db.ledgerEntry.deleteMany({ where: { residentId } });
        await db.paymentAllocation.deleteMany({
          where: { payment: { residentId } },
        });
        await db.payment.deleteMany({ where: { residentId } });
        await db.invoiceLine.deleteMany({
          where: { invoice: { residentId } },
        });
        await db.invoice.deleteMany({ where: { residentId } });
        await db.bedAllocation.deleteMany({ where: { residentId } });
        await db.resident.deleteMany({ where: { id: residentId } });
      }
      await db.bed.deleteMany({ where: { propertyId: prop.id } });
      await db.room.deleteMany({ where: { propertyId: prop.id } });
      await db.roomType.deleteMany({ where: { propertyId: prop.id } });
      if (buildingId) {
        await db.floor.deleteMany({ where: { buildingId } });
      }
      await db.building.deleteMany({ where: { propertyId: prop.id } });
      await db.property.deleteMany({ where: { id: prop.id } });
    }
  }, 150000);
});
