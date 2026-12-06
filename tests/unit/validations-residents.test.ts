import { AgreementStatus } from "@prisma/client";
import { describe, expect, test } from "vitest";
import {
  checkInSchema,
  createResidentSchema,
  transferBedSchema,
} from "@/lib/validations/residents";

describe("resident and allocation validations", () => {
  test("validates resident onboarding and rejects oversized document lastFour", () => {
    expect(
      createResidentSchema.safeParse({
        propertyId: "prop_koramangala",
        firstName: "Vikash",
        lastName: "Kumar",
        email: "vikash@example.in",
        phone: "+91-9900112233",
        agreementStatus: AgreementStatus.SIGNED,
        emergencyName: "Suman Kumar",
        emergencyPhone: "+91-9900112244",
        emergencyRelationship: "Mother",
        documentType: "PASSPORT",
        documentLastFour: "4821",
      }).success,
    ).toBe(true);

    expect(
      createResidentSchema.safeParse({
        propertyId: "prop_koramangala",
        firstName: "Vikash",
        lastName: "Kumar",
        email: "vikash@example.in",
        phone: "+91-9900112233",
        agreementStatus: AgreementStatus.PENDING,
        emergencyName: "Suman Kumar",
        emergencyPhone: "+91-9900112244",
        emergencyRelationship: "Mother",
        documentType: "AADHAAR",
        documentLastFour: "123456789012",
      }).success,
    ).toBe(false);
  });

  test("checkInSchema requires explicit rulesAcknowledged true", () => {
    expect(
      checkInSchema.safeParse({
        allocationId: "alloc_1",
        rulesAcknowledged: false,
      }).success,
    ).toBe(false);

    expect(
      checkInSchema.safeParse({
        allocationId: "alloc_1",
        rulesAcknowledged: true,
      }).success,
    ).toBe(true);
  });

  test("transferBedSchema validates effectiveDate and reason", () => {
    expect(
      transferBedSchema.safeParse({
        residentId: "res_1",
        targetBedId: "bed_2",
        effectiveDate: "2026-12-15",
        reason: "Room upgrade",
      }).success,
    ).toBe(true);

    expect(
      transferBedSchema.safeParse({
        residentId: "res_1",
        targetBedId: "bed_2",
        effectiveDate: "15-12-2026",
        reason: "Room upgrade",
      }).success,
    ).toBe(false);
  });
});
