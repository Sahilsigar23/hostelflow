import { StaffRole } from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import { ConflictError } from "@/modules/auth/service";
import {
  acceptStaffInvitation,
  createStaffInvitation,
  getInvitationPreview,
  revokeStaffMember,
} from "@/modules/organizations/staff-service";
import {
  archiveProperty,
  createBuilding,
  createFloor,
  createProperty,
} from "@/modules/properties/service";

const createdPropertyIds: string[] = [];
const createdUserIds: string[] = [];
const createdInvitationIds: string[] = [];

afterAll(async () => {
  if (createdInvitationIds.length > 0) {
    await db.invitation.deleteMany({
      where: { id: { in: createdInvitationIds } },
    });
  }
  if (createdPropertyIds.length > 0) {
    await db.property.deleteMany({
      where: { id: { in: createdPropertyIds } },
    });
  }
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  await db.$disconnect();
});

async function getContextByEmail(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveStaffContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

describe("Phase 3: Properties, buildings, floors, and staff invite/revoke", () => {
  test("ADMINISTRATOR is blocked from unassigned property mutations and owner-only actions", async () => {
    const adminCtx = await getContextByEmail("admin@aaravresidency.in");

    await expect(
      createBuilding(adminCtx, {
        propertyId: "prop_indiranagar",
        name: "Unauthorized Block",
      }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      createProperty(adminCtx, {
        name: "Unauthorized Property",
        addressLine: "1 Main",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        billingDay: 1,
        noticePeriodDays: 30,
        defaultDeposit: "10000.00",
      }),
    ).rejects.toThrow(ForbiddenError);

    await expect(archiveProperty(adminCtx, "prop_koramangala")).rejects.toThrow(
      ForbiddenError,
    );
  });

  test("OWNER cannot archive a property with open allocations, but can create/structure/archive an empty property", async () => {
    const ownerCtx = await getContextByEmail("owner@aaravresidency.in");

    await expect(archiveProperty(ownerCtx, "prop_koramangala")).rejects.toThrow(
      ConflictError,
    );

    const prop = await createProperty(ownerCtx, {
      name: `Phase3 Test PG ${Date.now()}`,
      addressLine: "14, 1st Cross",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560076",
      billingDay: 5,
      noticePeriodDays: 15,
      defaultDeposit: "12000.00",
    });
    createdPropertyIds.push(prop.id);

    const ownerCtxWithNew = await getContextByEmail("owner@aaravresidency.in");
    const building = await createBuilding(ownerCtxWithNew, {
      propertyId: prop.id,
      name: "North Wing",
    });
    const floor = await createFloor(ownerCtxWithNew, {
      buildingId: building.id,
      name: "Ground Floor",
      level: 0,
    });
    expect(floor.level).toBe(0);

    const archived = await archiveProperty(ownerCtxWithNew, prop.id);
    expect(archived.archivedAt).not.toBeNull();
  });

  test("Staff invitation, acceptance, scoped access, and revocation lifecycle", async () => {
    const ownerCtx = await getContextByEmail("owner@aaravresidency.in");
    const inviteEmail = `staff-test-${Date.now()}@aaravresidency.in`;

    const invite = await createStaffInvitation(ownerCtx, {
      email: inviteEmail,
      role: StaffRole.ACCOUNTANT,
      propertyIds: ["prop_koramangala"],
    });
    createdInvitationIds.push(invite.invitationId);

    const preview = await getInvitationPreview(invite.rawToken);
    expect(preview).not.toBeNull();
    expect(preview?.email).toBe(inviteEmail);

    const accepted = await acceptStaffInvitation({
      token: invite.rawToken,
      fullName: "Neha Joshi",
      password: "Password#123",
    });
    createdUserIds.push(accepted.userId);

    // Token is single-use
    expect(await getInvitationPreview(invite.rawToken)).toBeNull();

    const staffCtx = await getContextByEmail(inviteEmail);
    expect(staffCtx.role).toBe(StaffRole.ACCOUNTANT);
    expect(staffCtx.allowedPropertyIds).toEqual(["prop_koramangala"]);

    const membership = await db.membership.findUniqueOrThrow({
      where: {
        organizationId_userId: {
          organizationId: ownerCtx.organization.id,
          userId: accepted.userId,
        },
      },
    });

    await revokeStaffMember(ownerCtx, membership.id);

    const updatedUser = await db.user.findUniqueOrThrow({
      where: { id: accepted.userId },
    });
    expect(updatedUser.sessionVersion).toBe(1);

    await expect(
      resolveStaffContextForUser({
        id: updatedUser.id,
        email: updatedUser.email!,
        name: updatedUser.name,
        sessionVersion: updatedUser.sessionVersion,
      }),
    ).rejects.toThrow(ForbiddenError);
  });
});
