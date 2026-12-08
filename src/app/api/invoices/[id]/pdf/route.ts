import { NextResponse, type NextRequest } from "next/server";
import { buildInvoicePdfBuffer } from "@/lib/pdf/invoice-pdf";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getScopedInvoiceDetail } from "@/modules/billing/service";
import { getResidentInvoiceForPortal } from "@/modules/portal/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    let invoice;
    try {
      const staffCtx = await resolveStaffContextForUser(user, {
        capability: "billing:read",
      });
      invoice = await getScopedInvoiceDetail(staffCtx, id);
    } catch (staffErr) {
      if (!(staffErr instanceof ForbiddenError)) {
        throw staffErr;
      }
      const residentCtx = await resolveResidentContextForUser(user);
      invoice = await getResidentInvoiceForPortal(residentCtx, id);
    }

    const pdfBytes = await buildInvoicePdfBuffer(invoice);
    const safeNumber = invoice.number.replace(/[^a-zA-Z0-9._-]/g, "-");

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeNumber}.pdf"`,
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
    if (err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: "Could not generate invoice PDF" },
      { status: 500 },
    );
  }
}
