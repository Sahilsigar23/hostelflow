"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireStaffContext } from "@/lib/permissions";
import { updateOrganization } from "@/modules/organizations/service";

export interface ActionFeedback {
  status?: "success" | "error";
  message?: string;
}

export async function updateOrganizationAction(
  _prevState: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "org:manage" });
    await updateOrganization(ctx, {
      name: String(formData.get("name") ?? ""),
      mode: String(formData.get("mode") ?? "PG") as "PG" | "PRIVATE_HOSTEL",
      timezone: String(formData.get("timezone") ?? "Asia/Kolkata"),
    });
    revalidatePath("/settings");
    revalidatePath("/overview");
    return { status: "success", message: "Organization settings saved." };
  } catch (err) {
    if (err instanceof ZodError) {
      return {
        status: "error",
        message: err.issues[0]?.message ?? "Invalid input",
      };
    }
    if (err instanceof Error) {
      return { status: "error", message: err.message };
    }
    return { status: "error", message: "Failed to update organization." };
  }
}
