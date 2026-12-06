"use server";

import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  recordPayment,
  recordSecurityDeposit,
  updatePaymentStatus,
} from "@/modules/payments/service";

export interface PaymentFeedback extends ActionFeedback {
  paymentId?: string;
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

export async function recordPaymentAction(
  formData: FormData,
): Promise<PaymentFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "payments:write" });
    const residentId = String(formData.get("residentId") ?? "");
    const invoiceId = String(formData.get("invoiceId") ?? "").trim();
    const note = String(formData.get("note") ?? "").trim();

    const result = await recordPayment(ctx, {
      residentId,
      amount: String(formData.get("amount") ?? ""),
      method: String(
        formData.get("method") ?? PaymentMethod.UPI,
      ) as PaymentMethod,
      status: String(formData.get("status") ?? PaymentStatus.CONFIRMED) as
        "PENDING" | "CONFIRMED" | "FAILED",
      idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
      invoiceId: invoiceId || undefined,
      note: note || undefined,
    });

    revalidatePath("/payments");
    revalidatePath(`/payments/ledger/${residentId}`);
    revalidatePath("/billing");
    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/overview");

    return {
      status: "success",
      paymentId: result.payment.id,
      message: result.idempotentReplay
        ? "Payment already recorded for this idempotency key."
        : `Payment recorded (${result.payment.status}).`,
    };
  } catch (err) {
    return parseError(err, "Could not record payment.");
  }
}

export async function updatePaymentStatusAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "payments:write" });
    const paymentId = String(formData.get("paymentId") ?? "");
    const invoiceId = String(formData.get("invoiceId") ?? "").trim();

    const updated = await updatePaymentStatus(ctx, {
      paymentId,
      status: String(formData.get("status") ?? "") as
        "CONFIRMED" | "FAILED" | "REVERSED",
      invoiceId: invoiceId || undefined,
    });

    revalidatePath("/payments");
    revalidatePath(`/payments/${paymentId}/receipt`);
    revalidatePath(`/payments/ledger/${updated.residentId}`);
    revalidatePath("/billing");
    revalidatePath(`/residents/${updated.residentId}`);

    return {
      status: "success",
      message: `Payment marked as ${updated.status}.`,
    };
  } catch (err) {
    return parseError(err, "Could not update payment status.");
  }
}

export async function recordSecurityDepositAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "payments:write" });
    const residentId = String(formData.get("residentId") ?? "");

    await recordSecurityDeposit(ctx, {
      residentId,
      amount: String(formData.get("amount") ?? ""),
      receivedOn: String(formData.get("receivedOn") ?? ""),
    });

    revalidatePath("/payments");
    revalidatePath(`/payments/ledger/${residentId}`);
    revalidatePath("/checkout");
    revalidatePath(`/residents/${residentId}`);

    return {
      status: "success",
      message: "Security deposit recorded separately from revenue.",
    };
  } catch (err) {
    return parseError(err, "Could not record security deposit.");
  }
}
