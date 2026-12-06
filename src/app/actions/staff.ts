"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { requireStaffContext } from "@/lib/permissions";
import {
  acceptStaffInvitation,
  createStaffInvitation,
  reactivateStaffMember,
  revokeStaffMember,
  updateStaffAccess,
} from "@/modules/organizations/staff-service";
import type { ActionFeedback } from "@/app/actions/organizations";

export interface InviteActionFeedback extends ActionFeedback {
  invitePath?: string;
}

function parseError(err: unknown, fallback: string): ActionFeedback {
  if (err instanceof ZodError) {
    return {
      status: "error",
      message: err.issues[0]?.message ?? "Invalid input.",
    };
  }
  if (err instanceof Error) {
    return { status: "error", message: err.message };
  }
  return { status: "error", message: fallback };
}

export async function inviteStaffAction(
  _prev: InviteActionFeedback,
  formData: FormData,
): Promise<InviteActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "staff:manage" });
    const propertyIds = formData
      .getAll("propertyIds")
      .map((v) => String(v))
      .filter(Boolean);

    const created = await createStaffInvitation(ctx, {
      email: String(formData.get("email") ?? ""),
      role: String(formData.get("role") ?? "MAINTENANCE") as
        "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE",
      propertyIds,
    });

    revalidatePath("/staff");
    return {
      status: "success",
      message:
        "Invitation created. Share the link below with your staff member.",
      invitePath: `/invite/${created.rawToken}`,
    };
  } catch (err) {
    return parseError(err, "Could not create invitation.");
  }
}

export async function updateStaffAccessAction(
  membershipId: string,
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "staff:manage" });
    const propertyIds = formData
      .getAll("propertyIds")
      .map((v) => String(v))
      .filter(Boolean);

    await updateStaffAccess(ctx, {
      membershipId,
      role: String(formData.get("role") ?? "MAINTENANCE") as
        "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE",
      propertyIds,
    });

    revalidatePath("/staff");
    revalidatePath("/overview");
    return {
      status: "success",
      message: "Staff access updated and active sessions refreshed.",
    };
  } catch (err) {
    return parseError(err, "Could not update staff access.");
  }
}

export async function revokeStaffMemberAction(
  membershipId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "staff:manage" });
    await revokeStaffMember(ctx, membershipId);
    revalidatePath("/staff");
    return {
      status: "success",
      message: "Staff access revoked and active sessions invalidated.",
    };
  } catch (err) {
    return parseError(err, "Could not revoke staff member.");
  }
}

export async function reactivateStaffMemberAction(
  membershipId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "staff:manage" });
    await reactivateStaffMember(ctx, membershipId);
    revalidatePath("/staff");
    return {
      status: "success",
      message: "Staff membership reactivated.",
    };
  } catch (err) {
    return parseError(err, "Could not reactivate staff member.");
  }
}

export async function acceptInviteAction(
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    await acceptStaffInvitation({
      token: String(formData.get("token") ?? ""),
      fullName: String(formData.get("fullName") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
  } catch (err) {
    return parseError(err, "Could not accept invitation.");
  }

  redirect("/login?invited=1");
}
