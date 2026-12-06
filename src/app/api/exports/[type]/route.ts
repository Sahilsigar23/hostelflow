import { NextRequest, NextResponse } from "next/server";
import {
  ForbiddenError,
  requireStaffContext,
  UnauthorizedError,
} from "@/lib/permissions";
import {
  generateReportCsv,
  type ExportReportType,
} from "@/modules/reports/service";

const VALID_TYPES = new Set<ExportReportType>([
  "occupancy",
  "dues",
  "collections",
  "expenses",
]);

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

    const propertyIdParam = request.nextUrl.searchParams.get("propertyId");
    const propertyId =
      propertyIdParam && propertyIdParam !== "ALL"
        ? propertyIdParam
        : undefined;

    const ctx = await requireStaffContext({
      capability: "reports:read",
      propertyId,
    });

    const { filename, csv } = await generateReportCsv(
      ctx,
      type as ExportReportType,
      { propertyId },
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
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
