import { AgreementStatus } from "@prisma/client";
import { z } from "zod";

export const BULK_IMPORT_TEMPLATE_HEADERS = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "emergencyName",
  "emergencyPhone",
  "emergencyRelationship",
  "agreementStatus",
  "bedCode",
  "startDate",
  "allocationMode",
  "rulesAcknowledged",
  "monthlyRent",
  "depositAmount",
  "openingBalanceDue",
  "openingBalanceEffectiveDate",
  "openingBalancePeriod",
] as const;

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine(
    (v) => v === undefined || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Use YYYY-MM-DD date format",
  );

const optionalNonNegMoney = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine(
    (v) => v === undefined || /^\d+(\.\d{1,2})?$/.test(v),
    "Enter a valid non-negative INR amount",
  );

const optionalPositiveMoney = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine(
    (v) => v === undefined || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0),
    "Enter a valid positive INR amount",
  );

const optionalPeriodSchema = z
  .string()
  .trim()
  .max(24, "Opening balance period too long")
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const bulkImportRowSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(60),
    lastName: z.string().trim().min(1, "Last name is required").max(60),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number is required")
      .max(20, "Phone number too long"),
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
      .min(2, "Emergency relationship is required")
      .max(40),
    agreementStatus: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : "PENDING"))
      .pipe(z.nativeEnum(AgreementStatus)),
    bedCode: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    startDate: optionalDateSchema,
    allocationMode: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : "CHECK_IN"))
      .pipe(z.enum(["CHECK_IN", "RESERVED"])),
    rulesAcknowledged: z
      .string()
      .trim()
      .optional()
      .transform((v) => {
        if (!v) return true;
        const lower = v.toLowerCase();
        if (lower === "false" || lower === "0" || lower === "no") return false;
        return true;
      }),
    monthlyRent: optionalPositiveMoney,
    depositAmount: optionalNonNegMoney,
    openingBalanceDue: optionalNonNegMoney,
    openingBalanceEffectiveDate: optionalDateSchema,
    openingBalancePeriod: optionalPeriodSchema,
  })
  .superRefine((data, ctx) => {
    if (data.bedCode && !data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "startDate (YYYY-MM-DD) is required when bedCode is provided.",
      });
    }
    if (
      data.bedCode &&
      data.allocationMode === "CHECK_IN" &&
      !data.rulesAcknowledged
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rulesAcknowledged"],
        message: "Immediate check-in requires rulesAcknowledged=true.",
      });
    }
    if (
      data.openingBalanceDue &&
      Number(data.openingBalanceDue) > 0 &&
      !data.openingBalanceEffectiveDate &&
      !data.openingBalancePeriod
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["openingBalanceEffectiveDate"],
        message:
          "openingBalanceEffectiveDate or openingBalancePeriod is required when openingBalanceDue > 0.",
      });
    }
  });

export type BulkImportRowInput = z.infer<typeof bulkImportRowSchema>;
