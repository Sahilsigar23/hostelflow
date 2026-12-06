import { AllocationStatus, BedStatus } from "@prisma/client";
import { describe, expect, test } from "vitest";
import {
  createBedSchema,
  createRoomSchema,
  createRoomTypeSchema,
} from "@/lib/validations/rooms";
import {
  computeOccupancyMetrics,
  resolveEffectiveBedState,
} from "@/modules/rooms/availability";

describe("room availability and validations", () => {
  test("resolveEffectiveBedState treats MAINTENANCE as blocking and BedAllocation as occupancy truth", () => {
    expect(resolveEffectiveBedState(BedStatus.MAINTENANCE, null)).toBe(
      "MAINTENANCE",
    );
    expect(
      resolveEffectiveBedState(BedStatus.VACANT, AllocationStatus.ACTIVE),
    ).toBe("OCCUPIED");
    expect(
      resolveEffectiveBedState(BedStatus.VACANT, AllocationStatus.RESERVED),
    ).toBe("RESERVED");
    expect(resolveEffectiveBedState(BedStatus.OCCUPIED, null)).toBe("VACANT");
  });

  test("computeOccupancyMetrics separates physical and sellable beds", () => {
    const metrics = computeOccupancyMetrics([
      {
        id: "1",
        bedStatus: BedStatus.OCCUPIED,
        openAllocationStatus: AllocationStatus.ACTIVE,
      },
      {
        id: "2",
        bedStatus: BedStatus.RESERVED,
        openAllocationStatus: AllocationStatus.RESERVED,
      },
      {
        id: "3",
        bedStatus: BedStatus.MAINTENANCE,
        openAllocationStatus: null,
      },
      {
        id: "4",
        bedStatus: BedStatus.VACANT,
        openAllocationStatus: null,
      },
    ]);

    expect(metrics.physicalBeds).toBe(4);
    expect(metrics.sellableBeds).toBe(3);
    expect(metrics.occupiedBeds).toBe(1);
    expect(metrics.reservedBeds).toBe(1);
    expect(metrics.sellableVacantBeds).toBe(1);
    expect(metrics.maintenanceBeds).toBe(1);
    expect(metrics.occupancyPercent).toBe(33);
  });

  test("room and bed schemas reject invalid sharing counts and negative rent", () => {
    expect(
      createRoomTypeSchema.safeParse({
        propertyId: "prop_1",
        name: "Twin",
        sharingCount: 0,
      }).success,
    ).toBe(false);

    expect(
      createBedSchema.safeParse({
        propertyId: "prop_1",
        roomId: "rm_1",
        code: "101-A",
        monthlyRent: "-100",
      }).success,
    ).toBe(false);

    expect(
      createRoomSchema.safeParse({
        propertyId: "prop_1",
        floorId: "flr_1",
        roomTypeId: "rt_1",
        number: "105",
        autoGenerateBeds: true,
        defaultMonthlyRent: "9000.00",
      }).success,
    ).toBe(true);
  });
});
