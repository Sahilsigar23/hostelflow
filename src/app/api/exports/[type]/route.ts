import { NextRequest, NextResponse } from "next/server";
import { buildReportPdfBuffer } from "@/lib/exports/report-pdf";
import { buildReportXlsxBuffer } from "@/lib/exports/report-xlsx";
import {
  ForbiddenError,
  requireStaffContext,
  UnauthorizedError,
} from "@/lib/permissions";
import {
  buildCsvDocument,
  getReportTabularData,
  type ExportReportType,
} from "@/modules/reports/service";

const VALID_TYPES = new Set<ExportReportType>([
  "occupancy",
  "dues",
  "collections",
  "expenses",
]);

const VALID_FORMATS = new Set(["csv", "xlsx", "pdf"]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
  try {
    const { type } = await context.params;
    if (!VALID_TYPES.has(type as ExportReportType)) {
      return NextResponse.json(
        { error: "Unsupported report export type." },
        { status: 400 },
      );
    }

    const format = (
      request.nextUrl.searchParams.get("format") ?? "csv"
    ).toLowerCase();
    if (!VALID_FORMATS.has(format)) {
      return NextResponse.json(
        { error: "Unsupported export format. Use csv, xlsx, or pdf." },
        { status: 400 },
      );
    }

    const propertyIdParam = request.nextUrl.searchParams.get("propertyId");
    const propertyId =
      propertyIdParam && propertyIdParam !== "ALL"
        ? propertyIdParam
        : undefined;

    const ctx = await requireStaffContext({
      capability: "reports:read",
      propertyId,
    });

    const report = await getReportTabularData(ctx, type as ExportReportType, {
      propertyId,
    });

    if (format === "xlsx") {
      const xlsxBytes = await buildReportXlsxBuffer(report);
      return new NextResponse(Buffer.from(xlsxBytes), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${report.baseFilename}.xlsx"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await buildReportPdfBuffer(report);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${report.baseFilename}.pdf"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const csv = buildCsvDocument(report.headers, report.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${report.baseFilename}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Could not generate report export." },
      { status: 500 },
    );
  }
}
