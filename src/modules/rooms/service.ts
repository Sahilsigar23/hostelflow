import { AllocationStatus, BedStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  createBedSchema,
  createRoomSchema,
  createRoomTypeSchema,
  toggleBedMaintenanceSchema,
  updateBedSchema,
  type CreateBedInput,
  type CreateRoomInput,
  type CreateRoomTypeInput,
  type ToggleBedMaintenanceInput,
  type UpdateBedInput,
} from "@/lib/validations/rooms";
import { ConflictError } from "@/modules/auth/service";
import {
  computeOccupancyMetrics,
  resolveEffectiveBedState,
} from "@/modules/rooms/availability";

export async function listRoomsAndOccupancy(
  ctx: StaffContext,
  options?: { propertyId?: string },
) {
  if (!hasStaffCapability(ctx.role, "rooms:read")) {
    throw new ForbiddenError("Room inventory read permission required");
  }

  if (
    options?.propertyId &&
    !ctx.allowedPropertyIds.includes(options.propertyId)
  ) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const targetPropertyIds = options?.propertyId
    ? [options.propertyId]
    : ctx.allowedPropertyIds;

  const [properties, totalOrgBeds] = await Promise.all([
    db.property.findMany({
      where: {
        organizationId: ctx.organization.id,
        id: { in: targetPropertyIds },
        archivedAt: null,
      },
      orderBy: { name: "asc" },
      include: {
        roomTypes: {
          orderBy: { name: "asc" },
        },
        buildings: {
          orderBy: { name: "asc" },
          include: {
            floors: {
              orderBy: { level: "asc" },
            },
          },
        },
        rooms: {
          where: { archivedAt: null },
          orderBy: { number: "asc" },
          include: {
            roomType: true,
            floor: {
              include: {
                building: true,
              },
            },
            beds: {
              where: { archivedAt: null },
              orderBy: { code: "asc" },
              include: {
                allocations: {
                  where: {
                    status: {
                      in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
                    },
                  },
                  include: {
                    resident: {
                      select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                      },
                    },
                  },
                  take: 1,
                },
              },
            },
          },
        },
      },
    }),
    db.bed.count({
      where: {
        archivedAt: null,
        property: {
          organizationId: ctx.organization.id,
          archivedAt: null,
        },
      },
    }),
  ]);

  const allAvailabilityInputs = properties.flatMap((prop) =>
    prop.rooms.flatMap((room) =>
      room.beds.map((bed) => ({
        id: bed.id,
        bedStatus: bed.status,
        openAllocationStatus: bed.allocations[0]?.status ?? null,
      })),
    ),
  );

  const metrics = computeOccupancyMetrics(allAvailabilityInputs);

  const serializedProperties = properties.map((prop) => ({
    id: prop.id,
    name: prop.name,
    roomTypes: prop.roomTypes.map((rt) => ({
      id: rt.id,
      name: rt.name,
      sharingCount: rt.sharingCount,
    })),
    floors: prop.buildings.flatMap((b) =>
      b.floors.map((f) => ({
        id: f.id,
        label: `${b.name} · ${f.name}`,
      })),
    ),
    rooms: prop.rooms.map((room) => ({
      id: room.id,
      number: room.number,
      roomTypeName: room.roomType.name,
      sharingCount: room.roomType.sharingCount,
      buildingName: room.floor.building.name,
      floorName: room.floor.name,
      floorLevel: room.floor.level,
      beds: room.beds.map((bed) => {
        const openAlloc = bed.allocations[0] ?? null;
        const effectiveState = resolveEffectiveBedState(
          bed.status,
          openAlloc?.status ?? null,
        );
        return {
          id: bed.id,
          code: bed.code,
          bedStatus: bed.status,
          effectiveState,
          monthlyRent: bed.monthlyRent.toString(),
          residentName: openAlloc
            ? `${openAlloc.resident.firstName} ${openAlloc.resident.lastName}`
            : null,
          residentId: openAlloc?.resident.id ?? null,
        };
      }),
    })),
  }));

  return {
    metrics,
    totalOrgBeds,
    bedQuota: ctx.organization.bedQuota,
    properties: serializedProperties,
  };
}

export async function createRoomType(
  ctx: StaffContext,
  input: CreateRoomTypeInput,
) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  const parsed = createRoomTypeSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  return db.$transaction(async (tx) => {
    const property = await tx.property.findFirst({
      where: {
        id: parsed.propertyId,
        organizationId: ctx.organization.id,
        archivedAt: null,
      },
      select: { id: true, name: true },
    });
    if (!property) {
      throw new NotFoundError("Active property not found");
    }

    const duplicate = await tx.roomType.findUnique({
      where: {
        propertyId_name: {
          propertyId: property.id,
          name: parsed.name,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictError(
        `Room type "${parsed.name}" already exists in ${property.name}.`,
      );
    }

    const roomType = await tx.roomType.create({
      data: {
        propertyId: property.id,
        name: parsed.name,
        sharingCount: parsed.sharingCount,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "ROOM_TYPE_CREATED",
      entityType: "RoomType",
      entityId: roomType.id,
      summary: `Created room type "${roomType.name}" (${roomType.sharingCount}-sharing) in ${property.name}.`,
    });

    return roomType;
  });
}

export async function createRoom(ctx: StaffContext, input: CreateRoomInput) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  const parsed = createRoomSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  if (parsed.autoGenerateBeds && !parsed.defaultMonthlyRent) {
    throw new ConflictError(
      "Monthly rent is required when auto-generating beds.",
    );
  }

  return db.$transaction(async (tx) => {
    const [property, floor, roomType] = await Promise.all([
      tx.property.findFirst({
        where: {
          id: parsed.propertyId,
          organizationId: ctx.organization.id,
          archivedAt: null,
        },
        select: { id: true, name: true },
      }),
      tx.floor.findUnique({
        where: { id: parsed.floorId },
        include: { building: { select: { propertyId: true } } },
      }),
      tx.roomType.findUnique({
        where: { id: parsed.roomTypeId },
      }),
    ]);

    if (!property) {
      throw new NotFoundError("Active property not found");
    }
    if (!floor || floor.building.propertyId !== property.id) {
      throw new ForbiddenError(
        "Selected floor does not belong to this property",
      );
    }
    if (!roomType || roomType.propertyId !== property.id) {
      throw new ForbiddenError(
        "Selected room type does not belong to this property",
      );
    }

    const existingRoom = await tx.room.findUnique({
      where: {
        propertyId_number: {
          propertyId: property.id,
          number: parsed.number,
        },
      },
      select: { id: true },
    });
    if (existingRoom) {
      throw new ConflictError(
        `Room "${parsed.number}" already exists in ${property.name}.`,
      );
    }

    if (parsed.autoGenerateBeds) {
      const [org, currentBeds] = await Promise.all([
        tx.organization.findUniqueOrThrow({
          where: { id: ctx.organization.id },
          select: { bedQuota: true, plan: true },
        }),
        tx.bed.count({
          where: {
            archivedAt: null,
            property: {
              organizationId: ctx.organization.id,
              archivedAt: null,
            },
          },
        }),
      ]);

      if (currentBeds + roomType.sharingCount > org.bedQuota) {
        throw new ConflictError(
          `Adding ${roomType.sharingCount} bed(s) exceeds your ${org.plan} plan quota (${currentBeds}/${org.bedQuota}).`,
        );
      }
    }

    const room = await tx.room.create({
      data: {
        propertyId: property.id,
        floorId: floor.id,
        roomTypeId: roomType.id,
        number: parsed.number,
      },
    });

    if (parsed.autoGenerateBeds && parsed.defaultMonthlyRent) {
      const suffixes = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const bedsData = Array.from({ length: roomType.sharingCount }, (_, i) => {
        const suffix = suffixes[i] ?? String(i + 1);
        return {
          propertyId: property.id,
          roomId: room.id,
          code: `${room.number}-${suffix}`,
          status: BedStatus.VACANT,
          monthlyRent: parsed.defaultMonthlyRent!,
        };
      });

      await tx.bed.createMany({ data: bedsData });
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "ROOM_CREATED",
      entityType: "Room",
      entityId: room.id,
      summary: `Created room ${room.number} (${roomType.name}) in ${property.name}.`,
    });

    return room;
  });
}

export async function createBed(ctx: StaffContext, input: CreateBedInput) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  const parsed = createBedSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  return db.$transaction(async (tx) => {
    const [org, currentBeds, room] = await Promise.all([
      tx.organization.findUniqueOrThrow({
        where: { id: ctx.organization.id },
        select: { bedQuota: true, plan: true },
      }),
      tx.bed.count({
        where: {
          archivedAt: null,
          property: {
            organizationId: ctx.organization.id,
            archivedAt: null,
          },
        },
      }),
      tx.room.findFirst({
        where: {
          id: parsed.roomId,
          propertyId: parsed.propertyId,
          archivedAt: null,
          property: {
            organizationId: ctx.organization.id,
            archivedAt: null,
          },
        },
        select: { id: true, number: true, propertyId: true },
      }),
    ]);

    if (!room) {
      throw new NotFoundError("Active room not found in this property");
    }

    if (currentBeds + 1 > org.bedQuota) {
      throw new ConflictError(
        `Bed quota reached (${currentBeds}/${org.bedQuota} on ${org.plan} plan).`,
      );
    }

    const duplicate = await tx.bed.findUnique({
      where: {
        propertyId_code: {
          propertyId: room.propertyId,
          code: parsed.code,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictError(
        `Bed code "${parsed.code}" already exists in this property.`,
      );
    }

    const bed = await tx.bed.create({
      data: {
        propertyId: room.propertyId,
        roomId: room.id,
        code: parsed.code,
        status: BedStatus.VACANT,
        monthlyRent: parsed.monthlyRent,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BED_CREATED",
      entityType: "Bed",
      entityId: bed.id,
      summary: `Created bed ${bed.code} in room ${room.number} at ₹${parsed.monthlyRent}/month.`,
    });

    return bed;
  });
}

export async function updateBed(ctx: StaffContext, input: UpdateBedInput) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  const parsed = updateBedSchema.parse(input);

  return db.$transaction(async (tx) => {
    const bed = await tx.bed.findUnique({
      where: { id: parsed.bedId },
      include: {
        property: { select: { organizationId: true, archivedAt: true } },
      },
    });

    if (
      !bed ||
      bed.archivedAt !== null ||
      bed.property.organizationId !== ctx.organization.id ||
      bed.property.archivedAt !== null
    ) {
      throw new NotFoundError("Active bed not found");
    }

    if (!ctx.allowedPropertyIds.includes(bed.propertyId)) {
      throw new ForbiddenError("Bed is outside your authorized property scope");
    }

    const duplicate = await tx.bed.findUnique({
      where: {
        propertyId_code: {
          propertyId: bed.propertyId,
          code: parsed.code,
        },
      },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== bed.id) {
      throw new ConflictError(`Bed code "${parsed.code}" already exists.`);
    }

    const updated = await tx.bed.update({
      where: { id: bed.id },
      data: {
        code: parsed.code,
        monthlyRent: parsed.monthlyRent,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BED_UPDATED",
      entityType: "Bed",
      entityId: bed.id,
      summary: `Updated bed ${updated.code} (rent ₹${parsed.monthlyRent}/month).`,
    });

    return updated;
  });
}

export async function setBedMaintenance(
  ctx: StaffContext,
  input: ToggleBedMaintenanceInput,
) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  const parsed = toggleBedMaintenanceSchema.parse(input);

  return db.$transaction(async (tx) => {
    const bed = await tx.bed.findUnique({
      where: { id: parsed.bedId },
      include: {
        property: { select: { organizationId: true, archivedAt: true } },
        allocations: {
          where: {
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          select: { id: true, status: true },
        },
      },
    });

    if (
      !bed ||
      bed.archivedAt !== null ||
      bed.property.organizationId !== ctx.organization.id ||
      bed.property.archivedAt !== null
    ) {
      throw new NotFoundError("Active bed not found");
    }

    if (!ctx.allowedPropertyIds.includes(bed.propertyId)) {
      throw new ForbiddenError("Bed is outside your authorized property scope");
    }

    if (parsed.inMaintenance && bed.allocations.length > 0) {
      throw new ConflictError(
        `Bed ${bed.code} has an open ${bed.allocations[0].status.toLowerCase()} allocation. Transfer or check out the resident before blocking for maintenance.`,
      );
    }

    const nextStatus = parsed.inMaintenance
      ? BedStatus.MAINTENANCE
      : BedStatus.VACANT;

    const updated = await tx.bed.update({
      where: { id: bed.id },
      data: { status: nextStatus },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: parsed.inMaintenance
        ? "BED_BLOCKED_MAINTENANCE"
        : "BED_RELEASED_MAINTENANCE",
      entityType: "Bed",
      entityId: bed.id,
      summary: parsed.inMaintenance
        ? `Marked bed ${bed.code} in maintenance (not sellable).`
        : `Released bed ${bed.code} from maintenance to vacant.`,
    });

    return updated;
  });
}

export async function archiveBed(ctx: StaffContext, bedId: string) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  return db.$transaction(async (tx) => {
    const bed = await tx.bed.findUnique({
      where: { id: bedId },
      include: {
        property: { select: { organizationId: true, archivedAt: true } },
        allocations: {
          where: {
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          select: { id: true },
        },
      },
    });

    if (
      !bed ||
      bed.archivedAt !== null ||
      bed.property.organizationId !== ctx.organization.id
    ) {
      throw new NotFoundError("Active bed not found");
    }

    if (!ctx.allowedPropertyIds.includes(bed.propertyId)) {
      throw new ForbiddenError("Bed is outside your authorized property scope");
    }

    if (bed.allocations.length > 0) {
      throw new ConflictError(
        `Cannot archive bed ${bed.code} while an active or reserved allocation exists.`,
      );
    }

    const archived = await tx.bed.update({
      where: { id: bed.id },
      data: { archivedAt: new Date() },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BED_ARCHIVED",
      entityType: "Bed",
      entityId: bed.id,
      summary: `Archived bed ${bed.code}.`,
    });

    return archived;
  });
}

export async function archiveRoom(ctx: StaffContext, roomId: string) {
  if (!hasStaffCapability(ctx.role, "rooms:write")) {
    throw new ForbiddenError("Room write permission required");
  }

  return db.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { id: roomId },
      include: {
        property: { select: { organizationId: true } },
      },
    });

    if (
      !room ||
      room.archivedAt !== null ||
      room.property.organizationId !== ctx.organization.id
    ) {
      throw new NotFoundError("Active room not found");
    }

    if (!ctx.allowedPropertyIds.includes(room.propertyId)) {
      throw new ForbiddenError(
        "Room is outside your authorized property scope",
      );
    }

    const openStays = await tx.bedAllocation.count({
      where: {
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        bed: { roomId: room.id },
      },
    });

    if (openStays > 0) {
      throw new ConflictError(
        `Cannot archive room ${room.number} while ${openStays} open allocation(s) exist.`,
      );
    }

    const now = new Date();
    await tx.bed.updateMany({
      where: { roomId: room.id, archivedAt: null },
      data: { archivedAt: now },
    });

    const archived = await tx.room.update({
      where: { id: room.id },
      data: { archivedAt: now },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "ROOM_ARCHIVED",
      entityType: "Room",
      entityId: room.id,
      summary: `Archived room ${room.number} and its beds.`,
    });

    return archived;
  });
}
