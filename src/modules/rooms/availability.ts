import { AllocationStatus, BedStatus } from "@prisma/client";

export type EffectiveBedState =
  "VACANT" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export interface BedAvailabilityInput {
  id: string;
  bedStatus: BedStatus;
  openAllocationStatus: AllocationStatus | null;
}

export interface OccupancyMetrics {
  physicalBeds: number;
  sellableBeds: number;
  occupiedBeds: number;
  reservedBeds: number;
  sellableVacantBeds: number;
  maintenanceBeds: number;
  occupancyPercent: number;
}

/**
 * Canonical availability rule:
 * - Bed.status === MAINTENANCE independently blocks a bed from sale/allocation.
 * - BedAllocation (ACTIVE / RESERVED) is the source of truth for occupied & reserved states.
 * - Otherwise the bed is VACANT (sellable).
 */
export function resolveEffectiveBedState(
  bedStatus: BedStatus,
  openAllocationStatus: AllocationStatus | null | undefined,
): EffectiveBedState {
  if (bedStatus === BedStatus.MAINTENANCE) {
    return "MAINTENANCE";
  }
  if (openAllocationStatus === AllocationStatus.ACTIVE) {
    return "OCCUPIED";
  }
  if (openAllocationStatus === AllocationStatus.RESERVED) {
    return "RESERVED";
  }
  return "VACANT";
}

export function computeOccupancyMetrics(
  beds: BedAvailabilityInput[],
): OccupancyMetrics {
  let occupiedBeds = 0;
  let reservedBeds = 0;
  let sellableVacantBeds = 0;
  let maintenanceBeds = 0;

  for (const bed of beds) {
    const state = resolveEffectiveBedState(
      bed.bedStatus,
      bed.openAllocationStatus,
    );
    if (state === "MAINTENANCE") {
      maintenanceBeds += 1;
    } else if (state === "OCCUPIED") {
      occupiedBeds += 1;
    } else if (state === "RESERVED") {
      reservedBeds += 1;
    } else {
      sellableVacantBeds += 1;
    }
  }

  const physicalBeds = beds.length;
  const sellableBeds = physicalBeds - maintenanceBeds;
  const occupancyPercent =
    sellableBeds > 0 ? Math.round((occupiedBeds / sellableBeds) * 100) : 0;

  return {
    physicalBeds,
    sellableBeds,
    occupiedBeds,
    reservedBeds,
    sellableVacantBeds,
    maintenanceBeds,
    occupancyPercent,
  };
}
