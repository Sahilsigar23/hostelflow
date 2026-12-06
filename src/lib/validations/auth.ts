import { AccommodationMode } from "@prisma/client";
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const signupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name must be under 80 characters"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be under 128 characters"),
  organizationName: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name must be under 100 characters"),
  mode: z.nativeEnum(AccommodationMode),
  propertyName: z
    .string()
    .trim()
    .min(2, "Property name must be at least 2 characters")
    .max(100, "Property name must be under 100 characters"),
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
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
