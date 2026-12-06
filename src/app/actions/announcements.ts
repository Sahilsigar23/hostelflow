"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  createPropertyAnnouncement,
  generateDueRentNotifications,
} from "@/modules/notifications/service";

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

export async function createAnnouncementAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "announcements:write",
      propertyId,
    });

    const result = await createPropertyAnnouncement(ctx, {
      propertyId,
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      notifyResidents: formData.get("notifyResidents") === "on",
    });

    revalidatePath("/announcements");
    revalidatePath("/portal");
    revalidatePath("/portal/notices");

    return {
      status: "success",
      message: `Announcement published (${result.notifiedCount} resident alert(s) sent).`,
    };
  } catch (err) {
    return parseError(err, "Could not publish announcement.");
  }
}

export async function sendDueRemindersAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "announcements:write",
      propertyId,
    });

    const res = await generateDueRentNotifications(ctx, { propertyId });

    revalidatePath("/announcements");
    revalidatePath("/portal/notices");
    revalidatePath("/portal");

    return {
      status: "success",
      message: `Sent ${res.createdCount} new rent reminder(s); skipped ${res.skippedCount} duplicate(s).`,
    };
  } catch (err) {
    return parseError(err, "Could not trigger rent reminders.");
  }
}
