import { AllocationStatus, BedStatus } from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import {
  allocateOrReserveBed,
  transferResidentBed,
} from "@/modules/allocations/service";
import { ConflictError } from "@/modules/auth/service";
import { createResidentWithOnboarding } from "@/modules/residents/service";

const createdResidentIds: string[] = [];
const createdBedIds: string[] = [];

afterAll(async () => {
  if (createdResidentIds.length > 0) {
    await db.bedAllocation.deleteMany({
      where: { residentId: { in: createdResidentIds } },
    });
    await db.resident.deleteMany({
      where: { id: { in: createdResidentIds } },
    });
  }
  if (createdBedIds.length > 0) {
    await db.bed.deleteMany({
      where: { id: { in: createdBedIds } },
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

describe("Phase 5: Resident onboarding, concurrent allocation, and transfers", () => {
  test("Cross-property isolation blocks admin from onboarding or allocating in unassigned property", async () => {
    const adminCtx = await getCtx("admin@aaravresidency.in");

    await expect(
      createResidentWithOnboarding(adminCtx, {
        propertyId: "prop_indiranagar",
        firstName: "Blocked",
        lastName: "User",
        email: `blocked-${Date.now()}@example.in`,
        phone: "+91-9000000001",
        agreementStatus: "PENDING",
        emergencyName: "Parent",
        emergencyPhone: "+91-9000000002",
        emergencyRelationship: "Parent",
      }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      allocateOrReserveBed(adminCtx, {
        residentId: "res_rohan",
        bedId: "bed_i_302a",
        startDate: "2026-12-10",
        immediateCheckIn: false,
        rulesAcknowledged: false,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("Concurrent bed allocations permit only one winner", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const ts = Date.now();

    const targetBed = await db.bed.create({
      data: {
        propertyId: "prop_koramangala",
        roomId: "rm_k_201",
        code: `CONC-${ts.toString().slice(-4)}`,
        status: BedStatus.VACANT,
        monthlyRent: "8200.00",
      },
    });
    createdBedIds.push(targetBed.id);

    const [r1, r2] = await Promise.all([
      createResidentWithOnboarding(ownerCtx, {
        propertyId: "prop_koramangala",
        firstName: "Race",
        lastName: "One",
        email: `race1-${ts}@example.in`,
        phone: "+91-9111111111",
        agreementStatus: "SIGNED",
        emergencyName: "Guardian One",
        emergencyPhone: "+91-9111111112",
        emergencyRelationship: "Father",
      }),
      createResidentWithOnboarding(ownerCtx, {
        propertyId: "prop_koramangala",
        firstName: "Race",
        lastName: "Two",
        email: `race2-${ts}@example.in`,
        phone: "+91-9222222221",
        agreementStatus: "SIGNED",
        emergencyName: "Guardian Two",
        emergencyPhone: "+91-9222222222",
        emergencyRelationship: "Mother",
      }),
    ]);
    createdResidentIds.push(r1.id, r2.id);

    const results = await Promise.allSettled([
      allocateOrReserveBed(ownerCtx, {
        residentId: r1.id,
        bedId: targetBed.id,
        startDate: "2026-12-06",
        immediateCheckIn: true,
        rulesAcknowledged: true,
      }),
      allocateOrReserveBed(ownerCtx, {
        residentId: r2.id,
        bedId: targetBed.id,
        startDate: "2026-12-06",
        immediateCheckIn: true,
        rulesAcknowledged: true,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictError,
    );
  });

  test("Blocked maintenance bed rejects allocation and failed transfer preserves previous allocation", async () => {
    const ownerCtx = await getCtx("owner@aaravresidency.in");
    const ts = Date.now();

    const [bedA, bedB] = await Promise.all([
      db.bed.create({
        data: {
          propertyId: "prop_koramangala",
          roomId: "rm_k_201",
          code: `TRA-${ts.toString().slice(-4)}`,
          status: BedStatus.VACANT,
          monthlyRent: "7800.00",
        },
      }),
      db.bed.create({
        data: {
          propertyId: "prop_koramangala",
          roomId: "rm_k_201",
          code: `TRB-${ts.toString().slice(-4)}`,
          status: BedStatus.VACANT,
          monthlyRent: "8900.00",
        },
      }),
    ]);
    createdBedIds.push(bedA.id, bedB.id);

    const resident = await createResidentWithOnboarding(ownerCtx, {
      propertyId: "prop_koramangala",
      firstName: "Transfer",
      lastName: "Tester",
      email: `transfer-${ts}@example.in`,
      phone: "+91-9333333331",
      agreementStatus: "SIGNED",
      emergencyName: "Guardian",
      emergencyPhone: "+91-9333333332",
      emergencyRelationship: "Sister",
    });
    createdResidentIds.push(resident.id);

    // Maintenance bed allocation rejected
    await expect(
      allocateOrReserveBed(ownerCtx, {
        residentId: resident.id,
        bedId: "bed_k_201b",
        startDate: "2026-12-06",
        immediateCheckIn: false,
        rulesAcknowledged: false,
      }),
    ).rejects.toThrow(ConflictError);

    // Check into bedA
    const initial = await allocateOrReserveBed(ownerCtx, {
      residentId: resident.id,
      bedId: bedA.id,
      startDate: "2026-12-06",
      immediateCheckIn: true,
      rulesAcknowledged: true,
    });

    // Attempt transfer to maintenance bed_k_201b -> fails and preserves initial ACTIVE allocation on bedA
    await expect(
      transferResidentBed(ownerCtx, {
        residentId: resident.id,
        targetBedId: "bed_k_201b",
        effectiveDate: "2026-12-10",
        reason: "Invalid maintenance transfer",
      }),
    ).rejects.toThrow(ConflictError);

    const stillActive = await db.bedAllocation.findUniqueOrThrow({
      where: { id: initial.id },
    });
    expect(stillActive.status).toBe(AllocationStatus.ACTIVE);
    expect(stillActive.bedId).toBe(bedA.id);

    // Valid transfer to bedB -> closes bedA allocation and opens bedB allocation
    const transferred = await transferResidentBed(ownerCtx, {
      residentId: resident.id,
      targetBedId: bedB.id,
      effectiveDate: "2026-12-12",
      reason: "Upgrade to twin sharing",
    });

    expect(transferred.status).toBe(AllocationStatus.ACTIVE);
    expect(transferred.bedId).toBe(bedB.id);

    const closedOld = await db.bedAllocation.findUniqueOrThrow({
      where: { id: initial.id },
    });
    expect(closedOld.status).toBe(AllocationStatus.ENDED);

    const refreshedBedA = await db.bed.findUniqueOrThrow({
      where: { id: bedA.id },
    });
    expect(refreshedBedA.status).toBe(BedStatus.VACANT);
  });
});
