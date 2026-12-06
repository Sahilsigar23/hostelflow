"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  allocateOrReserveBed,
  cancelReservation,
  checkInReservedAllocation,
  transferResidentBed,
} from "@/modules/allocations/service";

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

export async function allocateOrReserveBedAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "allocations:write" });
    const residentId = String(formData.get("residentId") ?? "");
    const rentRaw = String(formData.get("monthlyRent") ?? "").trim();
    const immediateCheckIn = formData.get("immediateCheckIn") === "on";
    const rulesAcknowledged = formData.get("rulesAcknowledged") === "on";

    await allocateOrReserveBed(ctx, {
      residentId,
      bedId: String(formData.get("bedId") ?? ""),
      startDate: String(formData.get("startDate") ?? ""),
      monthlyRent: rentRaw || undefined,
      reason: String(formData.get("reason") ?? "").trim() || undefined,
      immediateCheckIn,
      rulesAcknowledged,
    });

    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return {
      status: "success",
      message: immediateCheckIn
        ? "Resident checked in and bed allocated."
        : "Bed reserved for resident.",
    };
  } catch (err) {
    return parseError(err, "Could not allocate bed.");
  }
}

export async function checkInAllocationAction(
  residentId: string,
  allocationId: string,
  rulesAcknowledged: boolean,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "allocations:write" });
    await checkInReservedAllocation(ctx, {
      allocationId,
      rulesAcknowledged: rulesAcknowledged as true,
    });
    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: "Resident checked in successfully." };
  } catch (err) {
    return parseError(err, "Could not check in resident.");
  }
}

export async function cancelReservationAction(
  residentId: string,
  allocationId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "allocations:write" });
    await cancelReservation(ctx, allocationId);
    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return {
      status: "success",
      message: "Reservation cancelled and bed released.",
    };
  } catch (err) {
    return parseError(err, "Could not cancel reservation.");
  }
}

export async function transferBedAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "allocations:write" });
    const residentId = String(formData.get("residentId") ?? "");
    const rentRaw = String(formData.get("monthlyRent") ?? "").trim();

    await transferResidentBed(ctx, {
      residentId,
      targetBedId: String(formData.get("targetBedId") ?? ""),
      effectiveDate: String(formData.get("effectiveDate") ?? ""),
      monthlyRent: rentRaw || undefined,
      reason: String(formData.get("reason") ?? ""),
    });

    revalidatePath(`/residents/${residentId}`);
    revalidatePath("/residents");
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: "Resident transferred to new bed." };
  } catch (err) {
    return parseError(err, "Could not transfer resident.");
  }
}
