import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { FileValidationError } from "@/lib/files/validation";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { uploadPrivateResidentDocumentForPortal } from "@/modules/portal/service";
import { uploadPrivateResidentDocumentForStaff } from "@/modules/residents/service";

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const documentType = String(formData.get("documentType") ?? "").trim();
    const lastFour = String(formData.get("lastFour") ?? "").trim();
    const residentIdRaw = String(formData.get("residentId") ?? "").trim();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "Document file is required." },
        { status: 400 },
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());

    let staffCtx = null;
    try {
      staffCtx = await resolveStaffContextForUser(user, {
        capability: "residents:write",
      });
    } catch (err) {
      if (!(err instanceof ForbiddenError)) {
        throw err;
      }
    }

    if (staffCtx) {
      if (!residentIdRaw) {
        return NextResponse.json(
          { error: "residentId is required for staff document upload." },
          { status: 400 },
        );
      }
      const created = await uploadPrivateResidentDocumentForStaff(staffCtx, {
        residentId: residentIdRaw,
        documentType,
        lastFour,
        fileName: fileEntry.name,
        claimedMimeType: fileEntry.type,
        bytes,
      });
      return NextResponse.json({ document: created }, { status: 201 });
    }

    const residentCtx = await resolveResidentContextForUser(user);
    if (residentIdRaw && residentIdRaw !== residentCtx.resident.id) {
      return NextResponse.json(
        { error: "Cannot upload documents for another resident." },
        { status: 403 },
      );
    }

    const created = await uploadPrivateResidentDocumentForPortal(residentCtx, {
      documentType,
      lastFour,
      fileName: fileEntry.name,
      claimedMimeType: fileEntry.type,
      bytes,
    });
    return NextResponse.json({ document: created }, { status: 201 });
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
    if (err instanceof FileValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid document metadata." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Could not store resident document." },
      { status: 500 },
    );
  }
}
