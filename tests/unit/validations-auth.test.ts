import { AccommodationMode } from "@prisma/client";
import { describe, expect, test } from "vitest";
import { loginSchema, signupSchema } from "@/lib/validations/auth";

describe("auth validation schemas", () => {
  test("normalizes valid login emails", () => {
    const parsed = loginSchema.safeParse({
      email: "  OWNER@AaravResidency.in ",
      password: "secret",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("owner@aaravresidency.in");
    }
  });

  test("rejects short signup passwords", () => {
    const parsed = signupSchema.safeParse({
      fullName: "Vikram Mehta",
      email: "vikram@example.in",
      password: "short",
      organizationName: "Sunrise Living",
      mode: AccommodationMode.PG,
      propertyName: "HSR Wing A",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560102",
    });
    expect(parsed.success).toBe(false);
  });
});
