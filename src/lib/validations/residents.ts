import { AgreementStatus, DocumentVerification } from "@prisma/client";
import { z } from "zod";

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format");

const optionalDecimalString = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid non-negative INR amount")
  .optional();

export const createResidentSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required")
    .max(60, "First name too long"),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required")
    .max(60, "Last name too long"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number is required")
    .max(20, "Phone number too long"),
  agreementStatus: z
    .nativeEnum(AgreementStatus)
    .default(AgreementStatus.PENDING),
  emergencyName: z
    .string()
    .trim()
    .min(2, "Emergency contact name is required")
    .max(80),
  emergencyPhone: z
    .string()
    .trim()
    .min(7, "Emergency contact phone is required")
    .max(20),
  emergencyRelationship: z
    .string()
    .trim()
    .min(2, "Emergency contact relationship is required")
    .max(40),
  documentType: z.string().trim().max(40).optional(),
  documentLastFour: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,4}$/, "Enter only the last 2–4 characters")
    .optional(),
  portalPassword: z
    .string()
    .min(8, "Portal password must be at least 8 characters")
    .max(128)
    .optional(),
});

export const updateResidentSchema = z.object({
  residentId: z.string().trim().min(1),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(7).max(20),
  agreementStatus: z.nativeEnum(AgreementStatus),
  emergencyName: z.string().trim().min(2).max(80),
  emergencyPhone: z.string().trim().min(7).max(20),
  emergencyRelationship: z.string().trim().min(2).max(40),
});

export const addResidentDocumentSchema = z.object({
  residentId: z.string().trim().min(1),
  documentType: z.string().trim().min(2, "Document type is required").max(40),
  lastFour: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,4}$/, "Store only the last 2–4 characters"),
});

export const verifyDocumentSchema = z.object({
  documentId: z.string().trim().min(1),
  status: z.enum([
    DocumentVerification.VERIFIED,
    DocumentVerification.REJECTED,
  ]),
});

export const enablePortalSchema = z.object({
  residentId: z.string().trim().min(1),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export const reserveOrAllocateBedSchema = z.object({
  residentId: z.string().trim().min(1, "Resident is required"),
  bedId: z.string().trim().min(1, "Bed is required"),
  startDate: dateOnlySchema,
  monthlyRent: optionalDecimalString,
  reason: z.string().trim().max(180).optional(),
  immediateCheckIn: z.boolean().default(false),
  rulesAcknowledged: z.boolean().default(false),
});

export const checkInSchema = z.object({
  allocationId: z.string().trim().min(1, "Allocation is required"),
  rulesAcknowledged: z.literal(true, {
    message: "Resident must acknowledge hostel rules before check-in",
  }),
});

export const transferBedSchema = z.object({
  residentId: z.string().trim().min(1, "Resident is required"),
  targetBedId: z.string().trim().min(1, "Target bed is required"),
  effectiveDate: dateOnlySchema,
  monthlyRent: optionalDecimalString,
  reason: z.string().trim().min(2, "Transfer reason is required").max(180),
});

export type CreateResidentInput = z.infer<typeof createResidentSchema>;
export type UpdateResidentInput = z.infer<typeof updateResidentSchema>;
export type AddResidentDocumentInput = z.infer<
  typeof addResidentDocumentSchema
>;
export type VerifyDocumentInput = z.infer<typeof verifyDocumentSchema>;
export type EnablePortalInput = z.infer<typeof enablePortalSchema>;
export type ReserveOrAllocateBedInput = z.infer<
  typeof reserveOrAllocateBedSchema
>;
export type CheckInInput = z.infer<typeof checkInSchema>;
export type TransferBedInput = z.infer<typeof transferBedSchema>;
