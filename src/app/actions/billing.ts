"use server";

import { InvoiceLineKind } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  addInvoiceLineAdjustment,
  applyLateFeesForProperty,
  generateMonthlyInvoices,
} from "@/modules/billing/service";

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

export async function generateMonthlyInvoicesAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "billing:write",
      propertyId,
    });

    const result = await generateMonthlyInvoices(ctx, {
      propertyId,
      year: Number(formData.get("year") ?? new Date().getFullYear()),
      month: Number(formData.get("month") ?? new Date().getMonth() + 1),
    });

    revalidatePath("/billing");
    revalidatePath("/payments");
    revalidatePath("/overview");

    return {
      status: "success",
      message: `Generated ${result.createdCount} invoice(s); skipped ${result.skippedCount} already billed.`,
    };
  } catch (err) {
    return parseError(err, "Could not generate billing cycle.");
  }
}

export async function addInvoiceLineAdjustmentAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "billing:write" });
    const invoiceId = String(formData.get("invoiceId") ?? "");

    await addInvoiceLineAdjustment(ctx, {
      invoiceId,
      kind: String(formData.get("kind") ?? InvoiceLineKind.ADJUSTMENT) as
        "DISCOUNT" | "FEE" | "ADJUSTMENT",
      direction:
        String(formData.get("direction") ?? "DEBIT") === "CREDIT"
          ? "CREDIT"
          : "DEBIT",
      description: String(formData.get("description") ?? ""),
      amount: String(formData.get("amount") ?? ""),
    });

    revalidatePath("/billing");
    revalidatePath(`/billing/${invoiceId}/print`);
    revalidatePath("/payments");
    return {
      status: "success",
      message: "Invoice adjustment saved and posted to resident ledger.",
    };
  } catch (err) {
    return parseError(err, "Could not save invoice adjustment.");
  }
}

export async function applyLateFeesAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const asOfRaw = String(formData.get("asOfDate") ?? "").trim();
    const ctx = await requireStaffContext({
      capability: "billing:write",
      propertyId,
    });

    const result = await applyLateFeesForProperty(ctx, {
      propertyId,
      asOfDate: asOfRaw || undefined,
    });

    revalidatePath("/billing");
    revalidatePath("/payments");
    revalidatePath("/overview");

    return {
      status: "success",
      message: `Applied late fees to ${result.appliedCount} overdue invoice(s) (INR ${result.totalFeeApplied} total); skipped ${result.skippedCount}.`,
    };
  } catch (err) {
    return parseError(err, "Could not apply late fees.");
  }
}
