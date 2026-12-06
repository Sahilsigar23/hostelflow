"use server";

import { TicketPriority } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireResidentContext } from "@/lib/permissions";
import {
  createResidentComplaint,
  markResidentNotificationRead,
  reopenResidentComplaint,
} from "@/modules/portal/service";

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

export async function submitResidentComplaintAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireResidentContext();
    await createResidentComplaint(ctx, {
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      priority: String(
        formData.get("priority") ?? TicketPriority.NORMAL,
      ) as TicketPriority,
    });

    revalidatePath("/portal");
    revalidatePath("/portal/complaints");
    revalidatePath("/maintenance");

    return {
      status: "success",
      message: "Maintenance request submitted.",
    };
  } catch (err) {
    return parseError(err, "Could not submit maintenance request.");
  }
}

export async function reopenResidentComplaintAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireResidentContext();
    await reopenResidentComplaint(ctx, {
      ticketId: String(formData.get("ticketId") ?? ""),
      note: String(formData.get("note") ?? ""),
    });

    revalidatePath("/portal/complaints");
    revalidatePath("/portal");
    revalidatePath("/maintenance");

    return {
      status: "success",
      message: "Ticket reopened for follow-up.",
    };
  } catch (err) {
    return parseError(err, "Could not reopen ticket.");
  }
}

export async function markNotificationReadAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireResidentContext();
    await markResidentNotificationRead(ctx, {
      notificationId: String(formData.get("notificationId") ?? ""),
    });

    revalidatePath("/portal/notices");
    revalidatePath("/portal");

    return {
      status: "success",
      message: "Notification marked as read.",
    };
  } catch (err) {
    return parseError(err, "Could not mark notification as read.");
  }
}
