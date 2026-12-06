"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionFeedback } from "@/app/actions/organizations";
import { requireStaffContext } from "@/lib/permissions";
import {
  archiveBed,
  archiveRoom,
  createBed,
  createRoom,
  createRoomType,
  setBedMaintenance,
  updateBed,
} from "@/modules/rooms/service";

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

export async function createRoomTypeAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "rooms:write",
      propertyId,
    });
    const rt = await createRoomType(ctx, {
      propertyId,
      name: String(formData.get("name") ?? ""),
      sharingCount: Number(formData.get("sharingCount") ?? 1),
    });
    revalidatePath("/rooms");
    return { status: "success", message: `Room type "${rt.name}" added.` };
  } catch (err) {
    return parseError(err, "Could not create room type.");
  }
}

export async function createRoomAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "rooms:write",
      propertyId,
    });
    const autoGenerateBeds = formData.get("autoGenerateBeds") === "on";
    const rentRaw = String(formData.get("defaultMonthlyRent") ?? "").trim();

    const room = await createRoom(ctx, {
      propertyId,
      floorId: String(formData.get("floorId") ?? ""),
      roomTypeId: String(formData.get("roomTypeId") ?? ""),
      number: String(formData.get("number") ?? ""),
      autoGenerateBeds,
      defaultMonthlyRent: rentRaw || undefined,
    });
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: `Room ${room.number} created.` };
  } catch (err) {
    return parseError(err, "Could not create room.");
  }
}

export async function createBedAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const propertyId = String(formData.get("propertyId") ?? "");
    const ctx = await requireStaffContext({
      capability: "rooms:write",
      propertyId,
    });
    const bed = await createBed(ctx, {
      propertyId,
      roomId: String(formData.get("roomId") ?? ""),
      code: String(formData.get("code") ?? ""),
      monthlyRent: String(formData.get("monthlyRent") ?? ""),
    });
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: `Bed ${bed.code} added.` };
  } catch (err) {
    return parseError(err, "Could not add bed.");
  }
}

export async function updateBedAction(
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "rooms:write" });
    const bed = await updateBed(ctx, {
      bedId: String(formData.get("bedId") ?? ""),
      code: String(formData.get("code") ?? ""),
      monthlyRent: String(formData.get("monthlyRent") ?? ""),
    });
    revalidatePath("/rooms");
    return { status: "success", message: `Updated bed ${bed.code}.` };
  } catch (err) {
    return parseError(err, "Could not update bed.");
  }
}

export async function toggleBedMaintenanceAction(
  bedId: string,
  inMaintenance: boolean,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "rooms:write" });
    const bed = await setBedMaintenance(ctx, { bedId, inMaintenance });
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return {
      status: "success",
      message: inMaintenance
        ? `Bed ${bed.code} marked in maintenance.`
        : `Bed ${bed.code} released to vacant.`,
    };
  } catch (err) {
    return parseError(err, "Could not update bed maintenance state.");
  }
}

export async function archiveBedAction(bedId: string): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "rooms:write" });
    const bed = await archiveBed(ctx, bedId);
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: `Archived bed ${bed.code}.` };
  } catch (err) {
    return parseError(err, "Could not archive bed.");
  }
}

export async function archiveRoomAction(
  roomId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "rooms:write" });
    const room = await archiveRoom(ctx, roomId);
    revalidatePath("/rooms");
    revalidatePath("/overview");
    return { status: "success", message: `Archived room ${room.number}.` };
  } catch (err) {
    return parseError(err, "Could not archive room.");
  }
}
