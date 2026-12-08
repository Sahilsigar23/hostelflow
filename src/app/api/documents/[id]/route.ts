import { NextResponse, type NextRequest } from "next/server";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getPrivateResidentDocumentForPortal } from "@/modules/portal/service";
import { getPrivateResidentDocumentForStaff } from "@/modules/residents/service";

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

    let docFile;
    try {
      const staffCtx = await resolveStaffContextForUser(user, {
        capability: "residents:read",
      });
      docFile = await getPrivateResidentDocumentForStaff(staffCtx, id);
    } catch (staffErr) {
      if (!(staffErr instanceof ForbiddenError)) {
        throw staffErr;
      }
      const residentCtx = await resolveResidentContextForUser(user);
      docFile = await getPrivateResidentDocumentForPortal(residentCtx, id);
    }

    return new NextResponse(Buffer.from(docFile.bytes), {
      status: 200,
      headers: {
        "Content-Type": docFile.mimeType,
        "Content-Disposition": `attachment; filename="${docFile.fileName}"`,
        "Content-Length": String(docFile.bytes.byteLength),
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
      { error: "Could not retrieve resident document." },
      { status: 500 },
    );
  }
}
