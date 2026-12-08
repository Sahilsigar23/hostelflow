import ExcelJS from "exceljs";
import { LateFeeType } from "@prisma/client";
import { describe, expect, test } from "vitest";
import { buildReportPdfBuffer } from "@/lib/exports/report-pdf";
import { buildReportXlsxBuffer } from "@/lib/exports/report-xlsx";
import { buildInvoicePdfBuffer } from "@/lib/pdf/invoice-pdf";
import {
  computeInvoiceDueDate,
  computeLateFeeAmount,
} from "@/modules/billing/service";

describe("Late fee calculation & export generation unit tests", () => {
  test("computeInvoiceDueDate clamps billing day to month length in UTC", () => {
    const marchDue = computeInvoiceDueDate(new Date(Date.UTC(2026, 2, 1)), 5);
    expect(marchDue.toISOString().slice(0, 10)).toBe("2026-03-05");

    const febDue = computeInvoiceDueDate(new Date(Date.UTC(2026, 1, 1)), 31);
    expect(febDue.toISOString().slice(0, 10)).toBe("2026-02-28");
  });

  test("computeLateFeeAmount handles FIXED, PERCENTAGE, caps, and excludes prior FEE lines (non-compounding)", () => {
    expect(
      computeLateFeeAmount({
        lateFeeType: LateFeeType.NONE,
        lateFeeValue: "500",
        lateFeeCap: "0",
        nonFeeBilledTotal: "10000",
        paidAmount: "0",
        currentBalanceDue: "10000",
      }).toString(),
    ).toBe("0");

    expect(
      computeLateFeeAmount({
        lateFeeType: LateFeeType.FIXED,
        lateFeeValue: "350.00",
        lateFeeCap: "200.00",
        nonFeeBilledTotal: "10000",
        paidAmount: "0",
        currentBalanceDue: "10000",
      }).toString(),
    ).toBe("200");

    // 10000 principal, 2000 paid -> 8000 principal outstanding (ignores 1000 extra fee inside total)
    // 5% of 8000 = 400 (not 5% of 9000 = 450)
    expect(
      computeLateFeeAmount({
        lateFeeType: LateFeeType.PERCENTAGE,
        lateFeeValue: "5",
        lateFeeCap: "1000",
        nonFeeBilledTotal: "10000",
        paidAmount: "2000",
        currentBalanceDue: "9000",
      }).toString(),
    ).toBe("400");

    // Cap applied on percentage fee: 10% of 8000 = 800 capped at 500
    expect(
      computeLateFeeAmount({
        lateFeeType: LateFeeType.PERCENTAGE,
        lateFeeValue: "10",
        lateFeeCap: "500",
        nonFeeBilledTotal: "10000",
        paidAmount: "2000",
        currentBalanceDue: "8000",
      }).toString(),
    ).toBe("500");
  });

  test("buildInvoicePdfBuffer and buildReportPdfBuffer emit valid %PDF- documents safely", async () => {
    const invoicePdf = await buildInvoicePdfBuffer({
      number: "INV-2026-12-0001-AAA",
      organizationName: "Aarav Residency Group",
      propertyName: "Koramangala Flagship",
      propertyAddress: "14th Main Rd, Bengaluru, KA 560034",
      residentName: "Neha Sharma",
      residentEmail: "neha@example.com",
      residentPhone: "+919876543210",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      dueDate: "2026-12-05",
      status: "ISSUED",
      subtotal: "10500.00",
      total: "10500.00",
      paidAmount: "2000.00",
      balanceDue: "8500.00",
      issuedAt: "2026-12-01T00:00:00.000Z",
      lines: [
        {
          id: "l1",
          kind: "RENT",
          description: "Monthly rent — ₹10,000 + Bed K-101",
          amount: "10000.00",
        },
        {
          id: "l2",
          kind: "FEE",
          description: "Late fee after grace",
          amount: "500.00",
        },
      ],
      payments: [
        {
          id: "p1",
          amountAllocated: "2000.00",
          method: "UPI",
          receivedAt: "2026-12-03T00:00:00.000Z",
        },
      ],
    });

    expect(Buffer.from(invoicePdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    expect(invoicePdf.byteLength).toBeGreaterThan(800);

    const reportPdf = await buildReportPdfBuffer({
      title: "HostelFlow - Open Dues",
      subtitle: "Koramangala Flagship",
      headers: ["Invoice #", "Resident", "Due (INR)"],
      rows: [["INV-2026-12-0001", "Neha Sharma", "8500.00"]],
    });

    expect(Buffer.from(reportPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    expect(reportPdf.byteLength).toBeGreaterThan(600);
  });

  test("buildReportXlsxBuffer creates a readable Excel workbook with formula sanitization", async () => {
    const xlsxBytes = await buildReportXlsxBuffer({
      sheetName: "Open Dues",
      title: "HostelFlow - Open Dues",
      subtitle: "Test Scope",
      headers: ["Invoice #", "Resident", "Balance Due (INR)"],
      rows: [
        ["INV-001", '=HYPERLINK("http://evil.example")', "8500.00"],
        ["INV-002", "Aarav Kumar", "0.00"],
      ],
    });

    expect(Buffer.from(xlsxBytes.slice(0, 2)).toString("ascii")).toBe("PK");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBytes as unknown as ArrayBuffer);
    const sheet = wb.getWorksheet("Open Dues");
    expect(sheet).toBeDefined();
    expect(sheet?.getRow(1).getCell(1).value).toBe("HostelFlow - Open Dues");
    expect(sheet?.getRow(5).getCell(2).value).toBe(
      '\'=HYPERLINK("http://evil.example")',
    );
  });
});
