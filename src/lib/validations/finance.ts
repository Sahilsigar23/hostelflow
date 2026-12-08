import { InvoiceLineKind, PaymentMethod, PaymentStatus } from "@prisma/client";
import { z } from "zod";

const positiveDecimalString = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid INR amount (up to 2 decimals)")
  .refine((v) => Number(v) > 0, "Amount must be greater than 0");

const nonNegativeDecimalString = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    "Enter a valid non-negative INR amount (up to 2 decimals)",
  );

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format");

export const generateBillingCycleSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export const addInvoiceLineSchema = z.object({
  invoiceId: z.string().trim().min(1, "Invoice is required"),
  kind: z.enum([
    InvoiceLineKind.DISCOUNT,
    InvoiceLineKind.FEE,
    InvoiceLineKind.ADJUSTMENT,
  ]),
  direction: z.enum(["DEBIT", "CREDIT"]).default("DEBIT"),
  description: z.string().trim().min(2, "Description is required").max(160),
  amount: positiveDecimalString,
});

export const recordPaymentSchema = z.object({
  residentId: z.string().trim().min(1, "Resident is required"),
  amount: positiveDecimalString,
  method: z.nativeEnum(PaymentMethod),
  status: z.enum([
    PaymentStatus.PENDING,
    PaymentStatus.CONFIRMED,
    PaymentStatus.FAILED,
  ]),
  idempotencyKey: z
    .string()
    .trim()
    .min(4, "Idempotency key is required")
    .max(120),
  invoiceId: z.string().trim().optional(),
  note: z.string().trim().max(240).optional(),
});

export const updatePaymentStatusSchema = z.object({
  paymentId: z.string().trim().min(1),
  status: z.enum([
    PaymentStatus.CONFIRMED,
    PaymentStatus.FAILED,
    PaymentStatus.REVERSED,
  ]),
  invoiceId: z.string().trim().optional(),
});

export const recordDepositSchema = z.object({
  residentId: z.string().trim().min(1, "Resident is required"),
  amount: positiveDecimalString,
  receivedOn: dateOnlySchema,
});

export const initiateCheckoutSchema = z.object({
  residentId: z.string().trim().min(1, "Resident is required"),
  noticeDate: dateOnlySchema,
});

export const addDeductionSchema = z.object({
  checkoutId: z.string().trim().min(1, "Checkout record is required"),
  amount: positiveDecimalString,
  reason: z.string().trim().min(2, "Deduction reason is required").max(180),
});

export const settleCheckoutSchema = z.object({
  checkoutId: z.string().trim().min(1, "Checkout record is required"),
  refundAmount: nonNegativeDecimalString,
  idempotencyKey: z
    .string()
    .trim()
    .min(4, "Idempotency key is required")
    .max(120),
  confirmPhysicalExit: z.boolean().default(true),
});

export const createExpenseSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  category: z.string().trim().min(2, "Category is required").max(60),
  vendor: z.string().trim().min(2, "Vendor is required").max(100),
  amount: positiveDecimalString,
  spentOn: dateOnlySchema,
  note: z.string().trim().max(240).optional(),
});

export const applyLateFeesSchema = z.object({
  propertyId: z.string().trim().min(1, "Property is required"),
  asOfDate: dateOnlySchema.optional(),
});

export type GenerateBillingCycleInput = z.infer<
  typeof generateBillingCycleSchema
>;
export type ApplyLateFeesInput = z.infer<typeof applyLateFeesSchema>;
export type AddInvoiceLineInput = z.infer<typeof addInvoiceLineSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type UpdatePaymentStatusInput = z.infer<
  typeof updatePaymentStatusSchema
>;
export type RecordDepositInput = z.infer<typeof recordDepositSchema>;
export type InitiateCheckoutInput = z.infer<typeof initiateCheckoutSchema>;
export type AddDeductionInput = z.infer<typeof addDeductionSchema>;
export type SettleCheckoutInput = z.infer<typeof settleCheckoutSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
