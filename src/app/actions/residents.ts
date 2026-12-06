"use server";

import { AgreementStatus, DocumentVerification } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  addResidentDocument,
  createResidentWithOnboarding,
  enableResidentPortalAccess,
  updateDocumentVerification,
  updateResidentProfile,
} from "@/modules/residents/service";

export interface ResidentCreateFeedback extends ActionFeedback {
  residentId?: string;
}

function parseError(err: unknown, fallback: string): ActionFeedback {
  if (err instanceof ZodError) {
    return {
      status: "error",
      message: err.issues[0]?.message ?? "Please check your inputs.",
    };
  }
  if (err instanceof Error) {
    return { status: "error", message: err.message };
  }
  return { status: "error", message: fallback };
}

export async function createResidentAction(
  formData: FormData,
): Promise<ResidentCreateFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "residents:write",
      propertyId,
    });

    const docType = String(formData.get("documentType") ?? "").trim();
    const docLastFour = String(formData.get("documentLastFour") ?? "").trim();
    const portalPassword = String(formData.get("portalPassword") ?? "");

    const resident = await createResidentWithOnboarding(ctx, {
      propertyId,
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      agreementStatus: String(
        formData.get("agreementStatus") ?? AgreementStatus.PENDING,
      ) as AgreementStatus,
      emergencyName: String(formData.get("emergencyName") ?? ""),
      emergencyPhone: String(formData.get("emergencyPhone") ?? ""),
      emergencyRelationship: String(
        formData.get("emergencyRelationship") ?? "",
      ),
      documentType: docType || undefined,
      documentLastFour: docLastFour || undefined,
      portalPassword: portalPassword || undefined,
    });

    revalidatePath("/residents");
    return {
      status: "success",
      message: `Onboarded ${resident.firstName} ${resident.lastName}.`,
      residentId: resident.id,
    };
  } catch (err) {
    return parseError(err, "Could not onboard resident.");
  }
}

export async function updateResidentAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "residents:write" });
    const residentId = String(formData.get("residentId") ?? "");

    await updateResidentProfile(ctx, {
      residentId,
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      agreementStatus: String(
        formData.get("agreementStatus") ?? AgreementStatus.PENDING,
      ) as AgreementStatus,
      emergencyName: String(formData.get("emergencyName") ?? ""),
      emergencyPhone: String(formData.get("emergencyPhone") ?? ""),
      emergencyRelationship: String(
        formData.get("emergencyRelationship") ?? "",
      ),
    });

    revalidatePath("/residents");
    revalidatePath(`/residents/${residentId}`);
    return { status: "success", message: "Resident profile updated." };
  } catch (err) {
    return parseError(err, "Could not update resident profile.");
  }
}

export async function addResidentDocumentAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "residents:write" });
    const residentId = String(formData.get("residentId") ?? "");

    await addResidentDocument(ctx, {
      residentId,
      documentType: String(formData.get("documentType") ?? ""),
      lastFour: String(formData.get("lastFour") ?? ""),
    });

    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    return { status: "success", message: "Document metadata recorded." };
  } catch (err) {
    return parseError(err, "Could not add document metadata.");
  }
}

export async function verifyResidentDocumentAction(
  residentId: string,
  documentId: string,
  status: "VERIFIED" | "REJECTED",
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "residents:write" });
    await updateDocumentVerification(ctx, {
      documentId,
      status:
        status === "VERIFIED"
          ? DocumentVerification.VERIFIED
          : DocumentVerification.REJECTED,
    });
    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    return { status: "success", message: `Document marked ${status}.` };
  } catch (err) {
    return parseError(err, "Could not update document verification.");
  }
}

export async function enableResidentPortalAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "residents:write" });
    const residentId = String(formData.get("residentId") ?? "");
    await enableResidentPortalAccess(ctx, {
      residentId,
      password: String(formData.get("password") ?? ""),
    });
    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    return { status: "success", message: "Resident portal login enabled." };
  } catch (err) {
    return parseError(err, "Could not enable resident portal login.");
  }
}
