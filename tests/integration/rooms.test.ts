import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import { ConflictError } from "@/modules/auth/service";
import {
  archiveBed,
  createBed,
  createRoom,
  createRoomType,
  listRoomsAndOccupancy,
  setBedMaintenance,
} from "@/modules/rooms/service";

const createdRoomIds: string[] = [];
const createdRoomTypeIds: string[] = [];
const createdBedIds: string[] = [];

afterAll(async () => {
  if (createdBedIds.length > 0) {
    await db.bed.deleteMany({ where: { id: { in: createdBedIds } } });
  }
  if (createdRoomIds.length > 0) {
    await db.room.deleteMany({ where: { id: { in: createdRoomIds } } });
  }
  if (createdRoomTypeIds.length > 0) {
    await db.roomType.deleteMany({
      where: { id: { in: createdRoomTypeIds } },
    });
  }
  await db.$disconnect();
});

async function getCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveStaffContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

describe("Phase 4: Room inventory, quota, maintenance blocks, and occupancy", () => {
  test("ACCOUNTANT cannot write rooms; ADMINISTRATOR cannot link cross-property floor/roomType", async () => {
    const accountantCtx = await getCtx("accountant@aaravresidency.in");
    await expect(
      createRoomType(accountantCtx, {
        propertyId: "prop_koramangala",
        name: "Unauthorized",
        sharingCount: 2,
      }),
    ).rejects.toThrow(ForbiddenError);

    const adminCtx = await getCtx("admin@aaravresidency.in");
    await expect(
      createRoom(adminCtx, {
        propertyId: "prop_indiranagar",
        floorId: "flr_i_1",
        roomTypeId: "rt_i_single",
        number: "999",
        autoGenerateBeds: false,
      }),
    ).rejects.toThrow(ForbiddenError);

    const ownerCtx = await getCtx("owner@aaravresidency.in");
    await expect(
      createRoom(ownerCtx, {
        propertyId: "prop_koramangala",
        floorId: "flr_i_1",
        roomTypeId: "rt_k_twin",
        number: "998",
        autoGenerateBeds: false,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("Maintenance blocking and archival are rejected on occupied beds", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");

    await expect(
      setBedMaintenance(ownerCtx, {
        bedId: "bed_k_101a",
        inMaintenance: true,
      }),
    ).rejects.toThrow(ConflictError);

    await expect(archiveBed(ownerCtx, "bed_k_101a")).rejects.toThrow(
      ConflictError,
    );
  });

  test("Bed quota enforcement and physical vs sellable occupancy reconciliation", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const originalQuota = ownerCtx.organization.bedQuota;

    const rt = await createRoomType(ownerCtx, {
      propertyId: "prop_koramangala",
      name: `Test Type ${Date.now()}`,
      sharingCount: 2,
    });
    createdRoomTypeIds.push(rt.id);

    const room = await createRoom(ownerCtx, {
      propertyId: "prop_koramangala",
      floorId: "flr_k_1",
      roomTypeId: rt.id,
      number: `T-${Date.now().toString().slice(-4)}`,
      autoGenerateBeds: false,
    });
    createdRoomIds.push(room.id);

    const bed = await createBed(ownerCtx, {
      propertyId: "prop_koramangala",
      roomId: room.id,
      code: `TB-${Date.now().toString().slice(-4)}`,
      monthlyRent: "8000.00",
    });
    createdBedIds.push(bed.id);

    const beforeMaint = await listRoomsAndOccupancy(ownerCtx, {
      propertyId: "prop_koramangala",
    });

    await setBedMaintenance(ownerCtx, { bedId: bed.id, inMaintenance: true });
    const duringMaint = await listRoomsAndOccupancy(ownerCtx, {
      propertyId: "prop_koramangala",
    });

    expect(duringMaint.metrics.physicalBeds).toBe(
      beforeMaint.metrics.physicalBeds,
    );
    expect(duringMaint.metrics.sellableBeds).toBe(
      beforeMaint.metrics.sellableBeds - 1,
    );

    // Quota check: temporarily set bedQuota to current count and verify rejection
    const currentBeds = await db.bed.count({
      where: {
        archivedAt: null,
        property: {
          organizationId: ownerCtx.organization.id,
          archivedAt: null,
        },
      },
    });
    await db.organization.update({
      where: { id: ownerCtx.organization.id },
      data: { bedQuota: currentBeds },
    });

    try {
      await expect(
        createBed(ownerCtx, {
          propertyId: "prop_koramangala",
          roomId: room.id,
          code: `OVER-${Date.now().toString().slice(-4)}`,
          monthlyRent: "8000.00",
        }),
      ).rejects.toThrow(ConflictError);
    } finally {
      await db.organization.update({
        where: { id: ownerCtx.organization.id },
        data: { bedQuota: originalQuota },
      });
    }
  });
});
