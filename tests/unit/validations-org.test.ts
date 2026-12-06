import { AccommodationMode, StaffRole } from "@prisma/client";
import { describe, expect, test } from "vitest";
import {
  createFloorSchema,
  inviteStaffSchema,
  propertySchema,
  updateOrganizationSchema,
} from "@/lib/validations/properties";

describe("organization, property, and staff validations", () => {
  test("validates decimal deposit and billingDay bounds on propertySchema", () => {
    const valid = propertySchema.safeParse({
      name: "BTM Hostel",
      addressLine: "12th Cross, BTM 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560076",
      billingDay: 5,
      noticePeriodDays: 30,
      defaultDeposit: "15000.00",
    });
    expect(valid.success).toBe(true);

    const invalidBilling = propertySchema.safeParse({
      name: "BTM Hostel",
      addressLine: "12th Cross, BTM 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560076",
      billingDay: 31,
      noticePeriodDays: 30,
      defaultDeposit: "15000.00",
    });
    expect(invalidBilling.success).toBe(false);

    const invalidDeposit = propertySchema.safeParse({
      name: "BTM Hostel",
      addressLine: "12th Cross, BTM 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560076",
      billingDay: 1,
      noticePeriodDays: 30,
      defaultDeposit: "-500",
    });
    expect(invalidDeposit.success).toBe(false);
  });

  test("validates organization, floor level, and staff invite inputs", () => {
    expect(
      updateOrganizationSchema.safeParse({
        name: "Aarav Residency",
        mode: AccommodationMode.PG,
        timezone: "Asia/Kolkata",
      }).success,
    ).toBe(true);

    expect(
      createFloorSchema.safeParse({
        buildingId: "bld_1",
        name: "Ground",
        level: 0,
      }).success,
    ).toBe(true);

    expect(
      inviteStaffSchema.safeParse({
        email: "new.staff@aaravresidency.in",
        role: StaffRole.ACCOUNTANT,
        propertyIds: [],
      }).success,
    ).toBe(false);
  });
});
