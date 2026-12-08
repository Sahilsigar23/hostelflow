import { describe, expect, test } from "vitest";
import { parseInvoiceSequenceNumber } from "@/modules/billing/service";
import { calculateNetRefundableDeposit } from "@/modules/checkout/service";

describe("Invoice sequence parsing and checkout deposit netting", () => {
  test("parseInvoiceSequenceNumber parses both seeded and property-suffixed formats", () => {
    expect(parseInvoiceSequenceNumber("INV-2026-12-0001")).toBe(1);
    expect(parseInvoiceSequenceNumber("INV-2026-12-0042-ALA")).toBe(42);
    expect(parseInvoiceSequenceNumber("INV-2028-04-1005-XYZ")).toBe(1005);
    expect(parseInvoiceSequenceNumber("CUSTOM-123")).toBe(0);
  });

  test("calculateNetRefundableDeposit subtracts deductions, prior refunds, and unpaid dues with zero floor", () => {
    expect(
      calculateNetRefundableDeposit({
        depositTotal: "15000.00",
        deductionsTotal: "1500.00",
        priorRefundsTotal: "0.00",
        unpaidDuesTotal: "4500.00",
      }).toFixed(2),
    ).toBe("9000.00");

    expect(
      calculateNetRefundableDeposit({
        depositTotal: "10000.00",
        deductionsTotal: "4000.00",
        priorRefundsTotal: "0.00",
        unpaidDuesTotal: "8000.00",
      }).toFixed(2),
    ).toBe("0.00");
  });
});
