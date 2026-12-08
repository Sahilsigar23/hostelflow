import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
  requireStaffContext,
} from "@/lib/permissions";
import { getBulkImportTemplateCsv } from "@/modules/imports/service";

export async function GET() {
  try {
    const ctx = await requireStaffContext({ capability: "residents:write" });
    const csv = getBulkImportTemplateCsv(ctx);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="hostelflow-residents-template.csv"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Could not download import template." },
      { status: 500 },
    );
  }
}
