"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import { createExpense } from "@/modules/expenses/service";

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

export async function createExpenseAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "expenses:write",
      propertyId,
    });
    const note = String(formData.get("note") ?? "").trim();

    await createExpense(ctx, {
      propertyId,
      category: String(formData.get("category") ?? ""),
      vendor: String(formData.get("vendor") ?? ""),
      amount: String(formData.get("amount") ?? ""),
      spentOn: String(formData.get("spentOn") ?? ""),
      note: note || undefined,
    });

    revalidatePath("/expenses");
    revalidatePath("/overview");
    return {
      status: "success",
      message: "Property expense logged.",
    };
  } catch (err) {
    return parseError(err, "Could not log expense.");
  }
}
