import {
  AllocationStatus,
  BedStatus,
  Prisma,
  ResidentStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  checkInSchema,
  reserveOrAllocateBedSchema,
  transferBedSchema,
  type CheckInInput,
  type ReserveOrAllocateBedInput,
  type TransferBedInput,
} from "@/lib/validations/residents";
import { ConflictError } from "@/modules/auth/service";

interface LockedBedRow {
  id: string;
  status: BedStatus;
  propertyId: string;
  monthlyRent: Prisma.Decimal;
  archivedAt: Date | null;
}

function toDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function handleAllocationUniqueError(err: unknown): never {
  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002"
  ) {
    throw new ConflictError(
      "Bed or resident already has an active or reserved allocation.",
    );
  }
  throw err;
}

/**
 * Reserves a bed OR immediately allocates and checks in a resident atomically.
 * Uses PostgreSQL row-level locking (`FOR UPDATE`) plus partial unique indexes.
 */
export async function allocateOrReserveBed(
  ctx: StaffContext,
  input: ReserveOrAllocateBedInput,
) {
  if (!hasStaffCapability(ctx.role, "allocations:write")) {
    throw new ForbiddenError("Bed allocation permission required");
  }

  const parsed = reserveOrAllocateBedSchema.parse(input);
  if (parsed.immediateCheckIn && !parsed.rulesAcknowledged) {
    throw new ConflictError(
      "Rules acknowledgement is required for immediate check-in.",
    );
  }

  try {
    return await db.$transaction(async (tx) => {
      const lockedBeds = await tx.$queryRaw<LockedBedRow[]>`
        SELECT id, status, "propertyId", "monthlyRent", "archivedAt"
        FROM "Bed"
        WHERE id = ${parsed.bedId}
        FOR UPDATE
      `;
      const bed = lockedBeds[0];
      if (!bed || bed.archivedAt !== null) {
        throw new NotFoundError("Active bed not found");
      }
      if (!ctx.allowedPropertyIds.includes(bed.propertyId)) {
        throw new ForbiddenError(
          "Target bed is outside your authorized property scope",
        );
      }
      if (bed.status === BedStatus.MAINTENANCE) {
        throw new ConflictError(
          "Blocked maintenance beds cannot be reserved or allocated.",
        );
      }

      const resident = await tx.resident.findFirst({
        where: {
          id: parsed.residentId,
          organizationId: ctx.organization.id,
        },
        select: {
          id: true,
          propertyId: true,
          firstName: true,
          lastName: true,
          status: true,
        },
      });
      if (!resident) {
        throw new NotFoundError("Resident not found");
      }
      if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
        throw new ForbiddenError("Resident is outside your authorized scope");
      }
      if (resident.propertyId !== bed.propertyId) {
        throw new ConflictError(
          "Bed must belong to the resident's assigned property (use transfer for cross-property moves).",
        );
      }
      if (resident.status === ResidentStatus.CHECKED_OUT) {
        throw new ConflictError("Checked-out residents cannot be allocated.");
      }

      const existingOpenOnBed = await tx.bedAllocation.findFirst({
        where: {
          bedId: bed.id,
          status: { in: [AllocationStatus.RESERVED, AllocationStatus.ACTIVE] },
        },
        select: { id: true },
      });
      if (existingOpenOnBed) {
        throw new ConflictError("This bed is already occupied or reserved.");
      }

      const existingOpenForResident = await tx.bedAllocation.findFirst({
        where: {
          residentId: resident.id,
          status: { in: [AllocationStatus.RESERVED, AllocationStatus.ACTIVE] },
        },
        select: { id: true },
      });
      if (existingOpenForResident) {
        throw new ConflictError(
          "Resident already has an active or reserved bed allocation.",
        );
      }

      const effectiveRent = parsed.monthlyRent ?? bed.monthlyRent.toString();
      const targetAllocStatus = parsed.immediateCheckIn
        ? AllocationStatus.ACTIVE
        : AllocationStatus.RESERVED;

      const allocation = await tx.bedAllocation.create({
        data: {
          bedId: bed.id,
          residentId: resident.id,
          status: targetAllocStatus,
          startDate: toDateOnly(parsed.startDate),
          monthlyRent: effectiveRent,
          reason:
            parsed.reason ||
            (parsed.immediateCheckIn ? "Direct check-in" : "Bed reservation"),
        },
      });

      if (parsed.immediateCheckIn) {
        await tx.checkIn.create({
          data: {
            allocationId: allocation.id,
            checkedInAt: new Date(),
            rulesAcknowledged: true,
          },
        });
        await tx.bed.update({
          where: { id: bed.id },
          data: { status: BedStatus.OCCUPIED },
        });
        await tx.resident.update({
          where: { id: resident.id },
          data: { status: ResidentStatus.ACTIVE },
        });
      } else {
        await tx.bed.update({
          where: { id: bed.id },
          data: { status: BedStatus.RESERVED },
        });
      }

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: parsed.immediateCheckIn ? "BED_CHECKED_IN" : "BED_RESERVED",
        entityType: "BedAllocation",
        entityId: allocation.id,
        summary: `${parsed.immediateCheckIn ? "Checked in" : "Reserved bed for"} ${resident.firstName} ${resident.lastName} at ₹${effectiveRent}/month.`,
      });

      return allocation;
    });
  } catch (err) {
    handleAllocationUniqueError(err);
  }
}

export async function checkInReservedAllocation(
  ctx: StaffContext,
  input: CheckInInput,
) {
  if (!hasStaffCapability(ctx.role, "allocations:write")) {
    throw new ForbiddenError("Bed allocation permission required");
  }

  const parsed = checkInSchema.parse(input);

  return db.$transaction(async (tx) => {
    const allocation = await tx.bedAllocation.findUnique({
      where: { id: parsed.allocationId },
      include: {
        resident: {
          select: {
            id: true,
            organizationId: true,
            propertyId: true,
            firstName: true,
            lastName: true,
          },
        },
        bed: { select: { id: true, code: true, status: true } },
        checkIn: { select: { id: true } },
      },
    });

    if (
      !allocation ||
      allocation.resident.organizationId !== ctx.organization.id
    ) {
      throw new NotFoundError("Allocation not found");
    }
    if (!ctx.allowedPropertyIds.includes(allocation.resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }
    if (allocation.status !== AllocationStatus.RESERVED) {
      throw new ConflictError(
        `Only RESERVED allocations can be checked in (current: ${allocation.status}).`,
      );
    }
    if (allocation.bed.status === BedStatus.MAINTENANCE) {
      throw new ConflictError(
        "Bed is currently in maintenance and cannot be checked in.",
      );
    }
    if (allocation.checkIn) {
      throw new ConflictError("Check-in has already been recorded.");
    }

    const updated = await tx.bedAllocation.update({
      where: { id: allocation.id },
      data: { status: AllocationStatus.ACTIVE },
    });

    await tx.checkIn.create({
      data: {
        allocationId: allocation.id,
        checkedInAt: new Date(),
        rulesAcknowledged: true,
      },
    });

    await tx.bed.update({
      where: { id: allocation.bed.id },
      data: { status: BedStatus.OCCUPIED },
    });

    await tx.resident.update({
      where: { id: allocation.resident.id },
      data: { status: ResidentStatus.ACTIVE },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_CHECKED_IN",
      entityType: "BedAllocation",
      entityId: allocation.id,
      summary: `Checked in ${allocation.resident.firstName} ${allocation.resident.lastName} into bed ${allocation.bed.code}.`,
    });

    return updated;
  });
}

export async function cancelReservation(
  ctx: StaffContext,
  allocationId: string,
) {
  if (!hasStaffCapability(ctx.role, "allocations:write")) {
    throw new ForbiddenError("Bed allocation permission required");
  }

  return db.$transaction(async (tx) => {
    const allocation = await tx.bedAllocation.findUnique({
      where: { id: allocationId },
      include: {
        resident: {
          select: {
            id: true,
            organizationId: true,
            propertyId: true,
            firstName: true,
            lastName: true,
          },
        },
        bed: { select: { id: true, code: true, status: true } },
      },
    });

    if (
      !allocation ||
      allocation.resident.organizationId !== ctx.organization.id
    ) {
      throw new NotFoundError("Reservation not found");
    }
    if (!ctx.allowedPropertyIds.includes(allocation.resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }
    if (allocation.status !== AllocationStatus.RESERVED) {
      throw new ConflictError("Only RESERVED allocations can be cancelled.");
    }

    const cancelled = await tx.bedAllocation.update({
      where: { id: allocation.id },
      data: {
        status: AllocationStatus.CANCELLED,
        endDate: new Date(),
      },
    });

    if (allocation.bed.status !== BedStatus.MAINTENANCE) {
      await tx.bed.update({
        where: { id: allocation.bed.id },
        data: { status: BedStatus.VACANT },
      });
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESERVATION_CANCELLED",
      entityType: "BedAllocation",
      entityId: allocation.id,
      summary: `Cancelled reservation on bed ${allocation.bed.code} for ${allocation.resident.firstName} ${allocation.resident.lastName}.`,
    });

    return cancelled;
  });
}

/**
 * Transfers an actively checked-in resident to a new sellable bed atomically.
 * If validation or locking fails at any point, the transaction rolls back and preserves the previous allocation.
 */
export async function transferResidentBed(
  ctx: StaffContext,
  input: TransferBedInput,
) {
  if (!hasStaffCapability(ctx.role, "allocations:write")) {
    throw new ForbiddenError("Bed transfer permission required");
  }

  const parsed = transferBedSchema.parse(input);

  try {
    return await db.$transaction(async (tx) => {
      const resident = await tx.resident.findFirst({
        where: {
          id: parsed.residentId,
          organizationId: ctx.organization.id,
        },
        select: {
          id: true,
          propertyId: true,
          firstName: true,
          lastName: true,
          status: true,
        },
      });
      if (!resident) {
        throw new NotFoundError("Resident not found");
      }
      if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
        throw new ForbiddenError("Resident is outside your authorized scope");
      }

      const currentAlloc = await tx.bedAllocation.findFirst({
        where: {
          residentId: resident.id,
          status: AllocationStatus.ACTIVE,
        },
        include: {
          bed: { select: { id: true, code: true } },
        },
      });
      if (!currentAlloc) {
        throw new ConflictError(
          "Resident does not have an active stay to transfer.",
        );
      }
      if (currentAlloc.bedId === parsed.targetBedId) {
        throw new ConflictError(
          "Target bed must be different from current bed.",
        );
      }

      // Lock both bed rows in deterministic ID order to avoid deadlocks
      const lockOrder = [currentAlloc.bedId, parsed.targetBedId].sort();
      const lockedBeds = await tx.$queryRaw<LockedBedRow[]>`
        SELECT id, status, "propertyId", "monthlyRent", "archivedAt"
        FROM "Bed"
        WHERE id IN (${Prisma.join(lockOrder)})
        FOR UPDATE
      `;

      const targetBed = lockedBeds.find((b) => b.id === parsed.targetBedId);
      if (!targetBed || targetBed.archivedAt !== null) {
        throw new NotFoundError("Target bed not found");
      }
      if (!ctx.allowedPropertyIds.includes(targetBed.propertyId)) {
        throw new ForbiddenError(
          "Target bed is outside your authorized property scope",
        );
      }
      if (targetBed.status === BedStatus.MAINTENANCE) {
        throw new ConflictError(
          "Cannot transfer to a bed blocked for maintenance.",
        );
      }

      const openOnTarget = await tx.bedAllocation.findFirst({
        where: {
          bedId: targetBed.id,
          status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        },
        select: { id: true },
      });
      if (openOnTarget) {
        throw new ConflictError("Target bed is already occupied or reserved.");
      }

      const effectiveDate = toDateOnly(parsed.effectiveDate);
      const nextRent = parsed.monthlyRent ?? targetBed.monthlyRent.toString();

      // Close previous allocation and release old bed
      await tx.bedAllocation.update({
        where: { id: currentAlloc.id },
        data: {
          status: AllocationStatus.ENDED,
          endDate: effectiveDate,
        },
      });

      await tx.bed.update({
        where: { id: currentAlloc.bedId },
        data: { status: BedStatus.VACANT },
      });

      // Open new active allocation and mark new bed OCCUPIED
      const nextAlloc = await tx.bedAllocation.create({
        data: {
          bedId: targetBed.id,
          residentId: resident.id,
          status: AllocationStatus.ACTIVE,
          startDate: effectiveDate,
          monthlyRent: nextRent,
          reason: parsed.reason,
        },
      });

      await tx.checkIn.create({
        data: {
          allocationId: nextAlloc.id,
          checkedInAt: new Date(),
          rulesAcknowledged: true,
        },
      });

      await tx.bed.update({
        where: { id: targetBed.id },
        data: { status: BedStatus.OCCUPIED },
      });

      if (targetBed.propertyId !== resident.propertyId) {
        await tx.resident.update({
          where: { id: resident.id },
          data: { propertyId: targetBed.propertyId },
        });
      }

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "BED_TRANSFERRED",
        entityType: "BedAllocation",
        entityId: nextAlloc.id,
        summary: `Transferred ${resident.firstName} ${resident.lastName} from ${currentAlloc.bed.code} to new bed (effective ${parsed.effectiveDate}).`,
      });

      return nextAlloc;
    });
  } catch (err) {
    handleAllocationUniqueError(err);
  }
}
