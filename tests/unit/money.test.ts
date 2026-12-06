import { LedgerEntryType } from "@prisma/client";
import { describe, expect, test } from "vitest";
import {
  computeProratedRent,
  formatINR,
  formatMoneyString,
  getMonthCycleBounds,
  toDecimal,
} from "@/lib/money";
import {
  createExpenseSchema,
  recordPaymentSchema,
  settleCheckoutSchema,
} from "@/lib/validations/finance";
import { computeResidentBalancesFromLedger } from "@/modules/ledger/service";

describe("Phase 6 unit tests: Decimal money, proration, ledger math, and finance schemas", () => {
  test("computes exact INR formatting and avoids IEEE-754 float drift", () => {
    const sum = toDecimal("0.10").plus(toDecimal("0.20"));
    expect(formatMoneyString(sum)).toBe("0.30");
    expect(formatINR("12500.5")).toContain("12,500.50");
  });

  test("computes mid-month proration accurately over exact month days", () => {
    const { periodStart, periodEnd } = getMonthCycleBounds(2026, 4); // April has 30 days
    // Allocation starting April 16 through end of month -> 15 active days out of 30 -> half rent
    const res = computeProratedRent({
      monthlyRent: "9000.00",
      cycleStart: periodStart,
      cycleEnd: periodEnd,
      activeStart: new Date(Date.UTC(2026, 3, 16)),
      activeEnd: null,
    });
    expect(res.totalDays).toBe(30);
    expect(res.activeDays).toBe(15);
    expect(formatMoneyString(res.amount)).toBe("4500.00");
  });

  test("computes resident balances keeping security deposit separate from rent dues", () => {
    const balance = computeResidentBalancesFromLedger({
      entries: [
        { type: LedgerEntryType.CHARGE, amount: "10000.00" },
        { type: LedgerEntryType.ADJUSTMENT, amount: "-500.00" },
        { type: LedgerEntryType.PAYMENT, amount: "-6000.00" },
        { type: LedgerEntryType.DEPOSIT_RECEIVED, amount: "15000.00" },
        { type: LedgerEntryType.DEPOSIT_DEDUCTION, amount: "1200.00" },
        { type: LedgerEntryType.REFUND, amount: "3800.00" },
      ],
      confirmedPaymentsTotal: "7000.00",
      allocatedPaymentsTotal: "6000.00",
    });

    // Net rent due = 10000 - 6000 - 500 = 3500.00 (untouched by 15000 deposit)
    expect(balance.rentBalanceDue).toBe("3500.00");
    // Refundable deposit = 15000 - 1200 - 3800 = 10000.00
    expect(balance.depositHeld).toBe("15000.00");
    expect(balance.refundableDepositBalance).toBe("10000.00");
    expect(balance.unallocatedPaymentCredit).toBe("1000.00");
  });

  test("rejects malformed decimal strings and negative refunds in Zod schemas", () => {
    expect(() =>
      recordPaymentSchema.parse({
        residentId: "res_1",
        amount: "0",
        method: "UPI",
        status: "CONFIRMED",
        idempotencyKey: "idem-001",
      }),
    ).toThrow();

    expect(() =>
      settleCheckoutSchema.parse({
        checkoutId: "chk_1",
        refundAmount: "-50.00",
        idempotencyKey: "refund-1",
      }),
    ).toThrow();

    expect(() =>
      createExpenseSchema.parse({
        propertyId: "prop_1",
        category: "Utilities",
        vendor: "BESCOM",
        amount: "1200.123",
        spentOn: "2026-12-06",
      }),
    ).toThrow();
  });
});
