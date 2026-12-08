"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireStaffContext } from "@/lib/permissions";
import {
  archiveProperty,
  createBuilding,
  createFloor,
  createProperty,
  renameBuilding,
  renameFloor,
  updateProperty,
} from "@/modules/properties/service";
import type { ActionFeedback } from "@/app/actions/organizations";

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

function readPropertyForm(formData: FormData) {
  return {
    name: String(formData.get("name") ?? ""),
    addressLine: String(formData.get("addressLine") ?? ""),
    city: String(formData.get("city") ?? ""),
    state: String(formData.get("state") ?? ""),
    postalCode: String(formData.get("postalCode") ?? ""),
    billingDay: Number(formData.get("billingDay") ?? 1),
    noticePeriodDays: Number(formData.get("noticePeriodDays") ?? 30),
    defaultDeposit: String(formData.get("defaultDeposit") ?? "0"),
    lateFeeType: String(formData.get("lateFeeType") ?? "NONE") as
      | "NONE"
      | "FIXED"
      | "PERCENTAGE",
    lateFeeGraceDays: Number(formData.get("lateFeeGraceDays") ?? 5),
    lateFeeValue: String(formData.get("lateFeeValue") ?? "0"),
    lateFeeCap: String(formData.get("lateFeeCap") ?? "0"),
  };
}

export async function createPropertyAction(
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "property:manage" });
    const prop = await createProperty(ctx, readPropertyForm(formData));
    revalidatePath("/properties");
    revalidatePath("/overview");
    return {
      status: "success",
      message: `Property "${prop.name}" created.`,
    };
  } catch (err) {
    return parseError(err, "Could not create property.");
  }
}

export async function updatePropertyAction(
  propertyId: string,
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({
      capability: "property:manage",
      propertyId,
    });
    const updated = await updateProperty(
      ctx,
      propertyId,
      readPropertyForm(formData),
    );
    revalidatePath("/properties");
    revalidatePath(`/properties/${propertyId}`);
    revalidatePath("/overview");
    return {
      status: "success",
      message: `Updated "${updated.name}".`,
    };
  } catch (err) {
    return parseError(err, "Could not update property.");
  }
}

export async function archivePropertyAction(
  propertyId: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({ capability: "org:manage" });
    const archived = await archiveProperty(ctx, propertyId);
    revalidatePath("/properties");
    revalidatePath(`/properties/${propertyId}`);
    revalidatePath("/overview");
    return {
      status: "success",
      message: `Archived "${archived.name}". Historical records are preserved.`,
    };
  } catch (err) {
    return parseError(err, "Could not archive property.");
  }
}

export async function createBuildingAction(
  propertyId: string,
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({
      capability: "property:manage",
      propertyId,
    });
    const building = await createBuilding(ctx, {
      propertyId,
      name: String(formData.get("name") ?? ""),
    });
    revalidatePath(`/properties/${propertyId}`);
    revalidatePath("/properties");
    return { status: "success", message: `Added building "${building.name}".` };
  } catch (err) {
    return parseError(err, "Could not add building.");
  }
}

export async function renameBuildingAction(
  propertyId: string,
  buildingId: string,
  name: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({
      capability: "property:manage",
      propertyId,
    });
    const updated = await renameBuilding(ctx, { buildingId, name });
    revalidatePath(`/properties/${propertyId}`);
    return { status: "success", message: `Renamed to "${updated.name}".` };
  } catch (err) {
    return parseError(err, "Could not rename building.");
  }
}

export async function createFloorAction(
  propertyId: string,
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({
      capability: "property:manage",
      propertyId,
    });
    const floor = await createFloor(ctx, {
      buildingId: String(formData.get("buildingId") ?? ""),
      name: String(formData.get("name") ?? ""),
      level: Number(formData.get("level") ?? 0),
    });
    revalidatePath(`/properties/${propertyId}`);
    return { status: "success", message: `Added floor "${floor.name}".` };
  } catch (err) {
    return parseError(err, "Could not add floor.");
  }
}

export async function renameFloorAction(
  propertyId: string,
  floorId: string,
  name: string,
): Promise<ActionFeedback> {
  try {
    const ctx = await requireStaffContext({
      capability: "property:manage",
      propertyId,
    });
    const updated = await renameFloor(ctx, { floorId, name });
    revalidatePath(`/properties/${propertyId}`);
    return {
      status: "success",
      message: `Renamed floor to "${updated.name}".`,
    };
  } catch (err) {
    return parseError(err, "Could not rename floor.");
  }
}
