import { AccommodationMode, StaffRole } from "@prisma/client";
import { z } from "zod";

const nonNegativeDecimalString = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    "Enter a valid non-negative INR amount (up to 2 decimals)",
  );

export const updateOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name must be under 100 characters"),
  mode: z.nativeEnum(AccommodationMode),
  timezone: z
    .string()
    .trim()
    .min(3, "Timezone is required")
    .max(64, "Timezone is too long"),
});

export const propertySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Property name must be at least 2 characters")
    .max(100, "Property name must be under 100 characters"),
  addressLine: z
    .string()
    .trim()
    .min(4, "Address is required")
    .max(180, "Address must be under 180 characters"),
  city: z
    .string()
    .trim()
    .min(2, "City is required")
    .max(60, "City must be under 60 characters"),
  state: z
    .string()
    .trim()
    .min(2, "State is required")
    .max(60, "State must be under 60 characters"),
  postalCode: z
    .string()
    .trim()
    .min(4, "Postal code is required")
    .max(12, "Postal code must be under 12 characters"),
  billingDay: z.coerce
    .number()
    .int()
    .min(1, "Billing day must be between 1 and 28")
    .max(28, "Billing day must be between 1 and 28"),
  noticePeriodDays: z.coerce
    .number()
    .int()
    .min(0, "Notice period cannot be negative")
    .max(90, "Notice period cannot exceed 90 days"),
  defaultDeposit: nonNegativeDecimalString,
  lateFeeType: z.enum(["NONE", "FIXED", "PERCENTAGE"]).default("NONE"),
  lateFeeGraceDays: z.coerce
    .number()
    .int()
    .min(0, "Grace days cannot be negative")
    .max(30, "Grace days cannot exceed 30 days")
    .default(5),
  lateFeeValue: nonNegativeDecimalString.default("0"),
  lateFeeCap: nonNegativeDecimalString.default("0"),
});

export const createBuildingSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  name: z
    .string()
    .trim()
    .min(1, "Building name is required")
    .max(60, "Building name must be under 60 characters"),
});

export const renameBuildingSchema = z.object({
  buildingId: z.string().trim().min(1),
  name: z
    .string()
    .trim()
    .min(1, "Building name is required")
    .max(60, "Building name must be under 60 characters"),
});

export const createFloorSchema = z.object({
  buildingId: z.string().trim().min(1, "Building is required"),
  name: z
    .string()
    .trim()
    .min(1, "Floor name is required")
    .max(60, "Floor name must be under 60 characters"),
  level: z.coerce
    .number()
    .int()
    .min(-3, "Floor level must be -3 or higher")
    .max(50, "Floor level must be 50 or lower"),
});

export const renameFloorSchema = z.object({
  floorId: z.string().trim().min(1),
  name: z
    .string()
    .trim()
    .min(1, "Floor name is required")
    .max(60, "Floor name must be under 60 characters"),
});

export const INVITABLE_STAFF_ROLES = [
  StaffRole.ADMINISTRATOR,
  StaffRole.ACCOUNTANT,
  StaffRole.MAINTENANCE,
] as const;

export const inviteStaffSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  role: z.enum(INVITABLE_STAFF_ROLES),
  propertyIds: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one property"),
});

export const updateStaffAccessSchema = z.object({
  membershipId: z.string().trim().min(1),
  role: z.enum(INVITABLE_STAFF_ROLES),
  propertyIds: z.array(z.string().trim().min(1)),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation link"),
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name must be under 80 characters"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be under 128 characters"),
});

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type PropertyInput = z.input<typeof propertySchema>;
export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type CreateFloorInput = z.infer<typeof createFloorSchema>;
export type InviteStaffInput = z.infer<typeof inviteStaffSchema>;
export type UpdateStaffAccessInput = z.infer<typeof updateStaffAccessSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
