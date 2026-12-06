import { z } from "zod";

const nonNegativeDecimalString = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    "Enter a valid non-negative INR amount (up to 2 decimals)",
  );

export const createRoomTypeSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  name: z
    .string()
    .trim()
    .min(2, "Room type name must be at least 2 characters")
    .max(60, "Room type name must be under 60 characters"),
  sharingCount: z.coerce
    .number()
    .int()
    .min(1, "Sharing count must be at least 1")
    .max(12, "Sharing count cannot exceed 12"),
});

export const createRoomSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  floorId: z.string().trim().min(1, "Floor is required"),
  roomTypeId: z.string().trim().min(1, "Room type is required"),
  number: z
    .string()
    .trim()
    .min(1, "Room number is required")
    .max(20, "Room number must be under 20 characters"),
  autoGenerateBeds: z.boolean().default(false),
  defaultMonthlyRent: nonNegativeDecimalString.optional(),
});

export const createBedSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  roomId: z.string().trim().min(1, "Room is required"),
  code: z
    .string()
    .trim()
    .min(1, "Bed code is required")
    .max(24, "Bed code must be under 24 characters"),
  monthlyRent: nonNegativeDecimalString,
});

export const updateBedSchema = z.object({
  bedId: z.string().trim().min(1, "Bed is required"),
  code: z
    .string()
    .trim()
    .min(1, "Bed code is required")
    .max(24, "Bed code must be under 24 characters"),
  monthlyRent: nonNegativeDecimalString,
});

export const toggleBedMaintenanceSchema = z.object({
  bedId: z.string().trim().min(1, "Bed is required"),
  inMaintenance: z.boolean(),
});

export type CreateRoomTypeInput = z.infer<typeof createRoomTypeSchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type CreateBedInput = z.infer<typeof createBedSchema>;
export type UpdateBedInput = z.infer<typeof updateBedSchema>;
export type ToggleBedMaintenanceInput = z.infer<
  typeof toggleBedMaintenanceSchema
>;
