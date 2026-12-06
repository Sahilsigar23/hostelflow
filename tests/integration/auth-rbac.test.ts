import { AllocationStatus, MembershipStatus, StaffRole } from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import {
  registerOwnerWithOrganization,
  revokeUserSessions,
} from "@/modules/auth/service";

const createdOrgIds: string[] = [];
const createdUserIds: string[] = [];

afterAll(async () => {
  if (createdOrgIds.length > 0) {
    await db.organization.deleteMany({
      where: { id: { in: createdOrgIds } },
    });
  }
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  await db.$disconnect();
});

describe("RBAC, tenancy, revocation, and DB constraints", () => {
  test("OWNER sees all non-archived org properties; ADMINISTRATOR is property-scoped", async () => {
    const ownerUser = await db.user.findUniqueOrThrow({
      where: { email: "owner@aaravresidency.in" },
    });
    const adminUser = await db.user.findUniqueOrThrow({
      where: { email: "admin@aaravresidency.in" },
    });

    const ownerCtx = await resolveStaffContextForUser({
      id: ownerUser.id,
      email: ownerUser.email!,
      name: ownerUser.name,
      sessionVersion: ownerUser.sessionVersion,
    });
    expect(ownerCtx.allowedPropertyIds).toContain("prop_koramangala");
    expect(ownerCtx.allowedPropertyIds).toContain("prop_indiranagar");

    const adminCtx = await resolveStaffContextForUser({
      id: adminUser.id,
      email: adminUser.email!,
      name: adminUser.name,
      sessionVersion: adminUser.sessionVersion,
    });
    expect(adminCtx.allowedPropertyIds).toEqual(["prop_koramangala"]);

    await expect(
      resolveStaffContextForUser(
        {
          id: adminUser.id,
          email: adminUser.email!,
          name: adminUser.name,
          sessionVersion: adminUser.sessionVersion,
        },
        { propertyId: "prop_indiranagar" },
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  test("MAINTENANCE is denied billing capability; RESIDENT is denied staff context", async () => {
    const maintUser = await db.user.findUniqueOrThrow({
      where: { email: "maintenance@aaravresidency.in" },
    });
    const residentUser = await db.user.findUniqueOrThrow({
      where: { email: "resident1@aaravresidency.in" },
    });

    await expect(
      resolveStaffContextForUser(
        {
          id: maintUser.id,
          email: maintUser.email!,
          name: maintUser.name,
          sessionVersion: maintUser.sessionVersion,
        },
        { capability: "billing:read" },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      resolveStaffContextForUser({
        id: residentUser.id,
        email: residentUser.email!,
        name: residentUser.name,
        sessionVersion: residentUser.sessionVersion,
      }),
    ).rejects.toThrow(ForbiddenError);

    const residentCtx = await resolveResidentContextForUser({
      id: residentUser.id,
      email: residentUser.email!,
      name: residentUser.name,
      sessionVersion: residentUser.sessionVersion,
    });
    expect(residentCtx.resident.email).toBe("resident1@aaravresidency.in");
  });

  test("cross-tenant denial, sessionVersion revocation, and membership revocation", async () => {
    const uniqueEmail = `test-owner-${Date.now()}@example.in`;
    const created = await registerOwnerWithOrganization({
      fullName: "Test Owner",
      email: uniqueEmail,
      password: "Password#123",
      organizationName: `Test Org ${Date.now()}`,
      mode: "PG",
      propertyName: "Test Property",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411001",
    });
    createdOrgIds.push(created.organizationId);
    createdUserIds.push(created.userId);

    const staffCtx = await resolveStaffContextForUser({
      id: created.userId,
      email: uniqueEmail,
      name: "Test Owner",
      sessionVersion: 0,
    });

    // Cross-tenant property access must fail
    await expect(
      resolveStaffContextForUser(staffCtx.user, {
        propertyId: "prop_koramangala",
      }),
    ).rejects.toThrow(ForbiddenError);

    // Revoking sessions increments sessionVersion
    const revoked = await revokeUserSessions(staffCtx, created.userId);
    expect(revoked.sessionVersion).toBe(1);

    // Revoked membership denies staff access
    await db.membership.update({
      where: {
        organizationId_userId: {
          organizationId: created.organizationId,
          userId: created.userId,
        },
      },
      data: { status: MembershipStatus.REVOKED, role: StaffRole.OWNER },
    });

    await expect(
      resolveStaffContextForUser({
        id: created.userId,
        email: uniqueEmail,
        name: "Test Owner",
        sessionVersion: 1,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("partial unique index rejects duplicate active bed allocation", async () => {
    await expect(
      db.bedAllocation.create({
        data: {
          bedId: "bed_k_101a",
          residentId: "res_karthik",
          status: AllocationStatus.ACTIVE,
          startDate: new Date("2026-12-06T00:00:00.000Z"),
          monthlyRent: "9500.00",
        },
      }),
    ).rejects.toThrow();
  });
});
