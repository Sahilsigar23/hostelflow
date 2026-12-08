"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  addDepositDeduction,
  approveCheckoutSettlement,
  initiateCheckoutNotice,
  settleCheckoutAndRefund,
} from "@/modules/checkout/service";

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

export async function initiateCheckoutNoticeAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "checkout:request" });
    const residentId = String(formData.get("residentId") ?? "");

    await initiateCheckoutNotice(ctx, {
      residentId,
      noticeDate: String(formData.get("noticeDate") ?? ""),
    });

    revalidatePath("/checkout");
    revalidatePath("/residents");
    revalidatePath(`/residents/${residentId}`);
    return {
      status: "success",
      message: "Checkout notice initiated.",
    };
  } catch (err) {
    return parseError(err, "Could not initiate checkout notice.");
  }
}

export async function addDepositDeductionAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "checkout:request" });

    await addDepositDeduction(ctx, {
      checkoutId: String(formData.get("checkoutId") ?? ""),
      amount: String(formData.get("amount") ?? ""),
      reason: String(formData.get("reason") ?? ""),
    });

    revalidatePath("/checkout");
    return {
      status: "success",
      message: "Deposit deduction added.",
    };
  } catch (err) {
    return parseError(err, "Could not add deposit deduction.");
  }
}

export async function approveCheckoutSettlementAction(
  checkoutId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "checkout:approve" });
    await approveCheckoutSettlement(ctx, checkoutId);
    revalidatePath("/checkout");
    return {
      status: "success",
      message: "Checkout settlement approved. Ready for refund and exit.",
    };
  } catch (err) {
    return parseError(err, "Could not approve checkout settlement.");
  }
}

export async function settleCheckoutAndRefundAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "checkout:approve" });
    const confirmPhysicalExit = formData.get("confirmPhysicalExit") === "on";

    const result = await settleCheckoutAndRefund(ctx, {
      checkoutId: String(formData.get("checkoutId") ?? ""),
      refundAmount: String(formData.get("refundAmount") ?? "0"),
      idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
      confirmPhysicalExit,
    });

    revalidatePath("/checkout");
    revalidatePath("/billing");
    revalidatePath("/payments");
    revalidatePath("/rooms");
    revalidatePath("/residents");
    revalidatePath("/overview");

    return {
      status: "success",
      message: result.idempotentReplay
        ? "Checkout settlement already recorded for this idempotency key."
        : "Checkout settled, unpaid dues netted, refund recorded, and bed released.",
    };
  } catch (err) {
    return parseError(err, "Could not settle checkout and refund.");
  }
}
