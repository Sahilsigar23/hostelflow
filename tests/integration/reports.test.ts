import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import { buildReportPdfBuffer } from "@/lib/exports/report-pdf";
import { buildReportXlsxBuffer } from "@/lib/exports/report-xlsx";
import {
  ForbiddenError,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import {
  generateReportCsv,
  getOperationalAnalytics,
  getReportTabularData,
} from "@/modules/reports/service";

afterAll(async () => {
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

describe("Phase 8 integration tests: analytics scoping and CSV export authorization", () => {
  test("MAINTENANCE role receives occupancy without financial KPIs and is denied CSV exports", async () => {
    const maintCtx = await getCtx("maintenance@aaravresidency.in");

    const analytics = await getOperationalAnalytics(maintCtx);
    expect(analytics.canViewFinance).toBe(false);
    expect(analytics.totalBilled).toBe("0.00");
    expect(analytics.openDues).toHaveLength(0);

    await expect(generateReportCsv(maintCtx, "occupancy")).rejects.toThrow(
      ForbiddenError,
    );
  });

  test("ADMINISTRATOR scoped to Koramangala cannot export Indiranagar data", async () => {
    const adminCtx = await getCtx("admin@aaravresidency.in");

    const scoped = await generateReportCsv(adminCtx, "occupancy");
    expect(scoped.csv).toContain("Koramangala");
    expect(scoped.csv).not.toContain("Indiranagar");

    await expect(
      generateReportCsv(adminCtx, "dues", { propertyId: "prop_indiranagar" }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("OWNER can export occupancy, dues, collections, and expenses CSVs across organization", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");

    const [occ, dues, col, exp] = await Promise.all([
      generateReportCsv(ownerCtx, "occupancy"),
      generateReportCsv(ownerCtx, "dues"),
      generateReportCsv(ownerCtx, "collections"),
      generateReportCsv(ownerCtx, "expenses"),
    ]);

    expect(occ.filename).toBe("hostelflow-occupancy.csv");
    expect(dues.filename).toBe("hostelflow-dues.csv");
    expect(col.filename).toBe("hostelflow-collections.csv");
    expect(exp.filename).toBe("hostelflow-expenses.csv");
    expect(occ.csv.startsWith("Property,Building,Floor")).toBe(true);
  });

  test("Authorized staff can export Excel (XLSX) and PDF reports while restricted roles remain blocked", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const maintCtx = await getCtx("maintenance@aaravresidency.in");

    await expect(getReportTabularData(maintCtx, "dues")).rejects.toThrow(
      ForbiddenError,
    );

    const duesReport = await getReportTabularData(ownerCtx, "dues");
    const [xlsxBytes, pdfBytes] = await Promise.all([
      buildReportXlsxBuffer(duesReport),
      buildReportPdfBuffer(duesReport),
    ]);

    expect(Buffer.from(xlsxBytes.slice(0, 2)).toString("ascii")).toBe("PK");
    expect(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });
});
