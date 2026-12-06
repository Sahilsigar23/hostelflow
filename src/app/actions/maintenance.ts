"use server";

import { TicketPriority, TicketStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  createStaffTicket,
  updateTicketWorkflow,
} from "@/modules/maintenance/service";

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

export async function createStaffTicketAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "maintenance:write",
      propertyId,
    });

    const roomId = String(formData.get("roomId") ?? "").trim();
    const assigneeId = String(formData.get("assigneeId") ?? "").trim();

    await createStaffTicket(ctx, {
      propertyId,
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      priority: String(
        formData.get("priority") ?? TicketPriority.NORMAL,
      ) as TicketPriority,
      roomId: roomId || undefined,
      assigneeId: assigneeId || undefined,
    });

    revalidatePath("/maintenance");
    revalidatePath("/overview");
    return {
      status: "success",
      message: "Maintenance ticket created.",
    };
  } catch (err) {
    return parseError(err, "Could not create maintenance ticket.");
  }
}

export async function updateTicketWorkflowAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "maintenance:write" });
    const assigneeRaw = String(formData.get("assigneeId") ?? "").trim();
    const priorityRaw = String(formData.get("priority") ?? "").trim();

    await updateTicketWorkflow(ctx, {
      ticketId: String(formData.get("ticketId") ?? ""),
      status: String(
        formData.get("status") ?? TicketStatus.IN_PROGRESS,
      ) as TicketStatus,
      priority: priorityRaw ? (priorityRaw as TicketPriority) : undefined,
      assigneeId: assigneeRaw === "" ? null : assigneeRaw,
      note: String(formData.get("note") ?? ""),
    });

    revalidatePath("/maintenance");
    revalidatePath("/portal/complaints");
    revalidatePath("/portal");
    revalidatePath("/overview");
    return {
      status: "success",
      message: "Ticket workflow updated.",
    };
  } catch (err) {
    return parseError(err, "Could not update maintenance ticket.");
  }
}
