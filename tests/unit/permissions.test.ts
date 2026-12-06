import { StaffRole } from "@prisma/client";
import { describe, expect, test } from "vitest";
import { hasStaffCapability } from "@/lib/permissions/capabilities";

describe("staff RBAC capabilities", () => {
  test("OWNER has full capabilities", () => {
    expect(hasStaffCapability(StaffRole.OWNER, "org:manage")).toBe(true);
    expect(hasStaffCapability(StaffRole.OWNER, "billing:write")).toBe(true);
    expect(hasStaffCapability(StaffRole.OWNER, "staff:manage")).toBe(true);
  });

  test("ADMINISTRATOR cannot manage organization billing/plan or write payments", () => {
    expect(hasStaffCapability(StaffRole.ADMINISTRATOR, "org:manage")).toBe(
      false,
    );
    expect(hasStaffCapability(StaffRole.ADMINISTRATOR, "payments:write")).toBe(
      false,
    );
    expect(
      hasStaffCapability(StaffRole.ADMINISTRATOR, "allocations:write"),
    ).toBe(true);
  });

  test("ACCOUNTANT is limited to finance and read-only resident/room views", () => {
    expect(hasStaffCapability(StaffRole.ACCOUNTANT, "billing:write")).toBe(
      true,
    );
    expect(hasStaffCapability(StaffRole.ACCOUNTANT, "payments:write")).toBe(
      true,
    );
    expect(hasStaffCapability(StaffRole.ACCOUNTANT, "expenses:write")).toBe(
      true,
    );
    expect(hasStaffCapability(StaffRole.ACCOUNTANT, "allocations:write")).toBe(
      false,
    );
    expect(hasStaffCapability(StaffRole.ACCOUNTANT, "staff:manage")).toBe(
      false,
    );
  });

  test("MAINTENANCE sees rooms and maintenance only", () => {
    expect(hasStaffCapability(StaffRole.MAINTENANCE, "maintenance:read")).toBe(
      true,
    );
    expect(hasStaffCapability(StaffRole.MAINTENANCE, "maintenance:write")).toBe(
      true,
    );
    expect(hasStaffCapability(StaffRole.MAINTENANCE, "residents:read")).toBe(
      false,
    );
    expect(hasStaffCapability(StaffRole.MAINTENANCE, "billing:read")).toBe(
      false,
    );
    expect(hasStaffCapability(StaffRole.MAINTENANCE, "expenses:read")).toBe(
      false,
    );
  });
});
