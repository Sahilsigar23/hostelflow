import { AllocationStatus, StaffRole } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  createBuildingSchema,
  createFloorSchema,
  propertySchema,
  renameBuildingSchema,
  renameFloorSchema,
  type CreateBuildingInput,
  type CreateFloorInput,
  type PropertyInput,
} from "@/lib/validations/properties";
import { ConflictError } from "@/modules/auth/service";

export async function listScopedProperties(
  ctx: StaffContext,
  options?: { includeArchived?: boolean; search?: string },
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  const includeArchived =
    ctx.role === StaffRole.OWNER && Boolean(options?.includeArchived);
  const search = options?.search?.trim();

  const properties = await db.property.findMany({
    where: {
      organizationId: ctx.organization.id,
      ...(ctx.role === StaffRole.OWNER
        ? {}
        : { id: { in: ctx.allowedPropertyIds } }),
      ...(includeArchived ? {} : { archivedAt: null }),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { city: { contains: search, mode: "insensitive" } },
              { state: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      _count: {
        select: {
          buildings: true,
          rooms: { where: { archivedAt: null } },
          beds: { where: { archivedAt: null } },
          residents: true,
        },
      },
    },
    orderBy: [{ archivedAt: "asc" }, { name: "asc" }],
  });

  return properties;
}

export async function getScopedPropertyDetail(
  ctx: StaffContext,
  propertyId: string,
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  if (
    ctx.role !== StaffRole.OWNER &&
    !ctx.allowedPropertyIds.includes(propertyId)
  ) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      organizationId: ctx.organization.id,
    },
    include: {
      buildings: {
        orderBy: { name: "asc" },
        include: {
          floors: {
            orderBy: { level: "asc" },
            include: {
              _count: {
                select: {
                  rooms: { where: { archivedAt: null } },
                },
              },
            },
          },
        },
      },
      _count: {
        select: {
          rooms: { where: { archivedAt: null } },
          beds: { where: { archivedAt: null } },
          residents: true,
        },
      },
    },
  });

  if (!property) {
    throw new NotFoundError("Property not found");
  }

  if (property.archivedAt !== null && ctx.role !== StaffRole.OWNER) {
    throw new ForbiddenError(
      "Archived properties can only be viewed by owners",
    );
  }

  return property;
}

export async function createProperty(ctx: StaffContext, input: PropertyInput) {
  if (ctx.role !== StaffRole.OWNER) {
    throw new ForbiddenError("Only owners can create new properties");
  }

  const parsed = propertySchema.parse(input);

  return db.$transaction(async (tx) => {
    const property = await tx.property.create({
      data: {
        organizationId: ctx.organization.id,
        name: parsed.name,
        addressLine: parsed.addressLine,
        city: parsed.city,
        state: parsed.state,
        postalCode: parsed.postalCode,
        billingDay: parsed.billingDay,
        noticePeriodDays: parsed.noticePeriodDays,
        defaultDeposit: parsed.defaultDeposit,
        lateFeeType: parsed.lateFeeType,
        lateFeeGraceDays: parsed.lateFeeGraceDays,
        lateFeeValue: parsed.lateFeeValue,
        lateFeeCap: parsed.lateFeeCap,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "PROPERTY_CREATED",
      entityType: "Property",
      entityId: property.id,
      summary: `Created property "${property.name}" in ${property.city}.`,
    });

    return property;
  });
}

export async function updateProperty(
  ctx: StaffContext,
  propertyId: string,
  input: PropertyInput,
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }
  if (!ctx.allowedPropertyIds.includes(propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const parsed = propertySchema.parse(input);

  return db.$transaction(async (tx) => {
    const existing = await tx.property.findFirst({
      where: {
        id: propertyId,
        organizationId: ctx.organization.id,
        archivedAt: null,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundError("Active property not found");
    }

    const updated = await tx.property.update({
      where: { id: propertyId },
      data: {
        name: parsed.name,
        addressLine: parsed.addressLine,
        city: parsed.city,
        state: parsed.state,
        postalCode: parsed.postalCode,
        billingDay: parsed.billingDay,
        noticePeriodDays: parsed.noticePeriodDays,
        defaultDeposit: parsed.defaultDeposit,
        lateFeeType: parsed.lateFeeType,
        lateFeeGraceDays: parsed.lateFeeGraceDays,
        lateFeeValue: parsed.lateFeeValue,
        lateFeeCap: parsed.lateFeeCap,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "PROPERTY_UPDATED",
      entityType: "Property",
      entityId: updated.id,
      summary: `Updated property "${updated.name}" policies and address.`,
    });

    return updated;
  });
}

export async function archiveProperty(ctx: StaffContext, propertyId: string) {
  if (ctx.role !== StaffRole.OWNER) {
    throw new ForbiddenError("Only owners can archive properties");
  }

  return db.$transaction(async (tx) => {
    const property = await tx.property.findFirst({
      where: {
        id: propertyId,
        organizationId: ctx.organization.id,
        archivedAt: null,
      },
      select: { id: true, name: true },
    });

    if (!property) {
      throw new NotFoundError("Active property not found");
    }

    const openStays = await tx.bedAllocation.count({
      where: {
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        bed: { propertyId: property.id },
      },
    });

    if (openStays > 0) {
      throw new ConflictError(
        `Cannot archive "${property.name}" while ${openStays} active or reserved bed allocation(s) exist.`,
      );
    }

    const archived = await tx.property.update({
      where: { id: property.id },
      data: { archivedAt: new Date() },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "PROPERTY_ARCHIVED",
      entityType: "Property",
      entityId: property.id,
      summary: `Archived property "${property.name}".`,
    });

    return archived;
  });
}

export async function createBuilding(
  ctx: StaffContext,
  input: CreateBuildingInput,
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  const parsed = createBuildingSchema.parse(input);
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

    const duplicate = await tx.building.findUnique({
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
        `Building "${parsed.name}" already exists in ${property.name}.`,
      );
    }

    const building = await tx.building.create({
      data: {
        propertyId: property.id,
        name: parsed.name,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BUILDING_CREATED",
      entityType: "Building",
      entityId: building.id,
      summary: `Added building "${building.name}" to ${property.name}.`,
    });

    return building;
  });
}

export async function renameBuilding(
  ctx: StaffContext,
  input: { buildingId: string; name: string },
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  const parsed = renameBuildingSchema.parse(input);

  return db.$transaction(async (tx) => {
    const building = await tx.building.findUnique({
      where: { id: parsed.buildingId },
      include: {
        property: { select: { organizationId: true, archivedAt: true } },
      },
    });

    if (
      !building ||
      building.property.organizationId !== ctx.organization.id ||
      building.property.archivedAt !== null
    ) {
      throw new NotFoundError("Building not found");
    }

    if (!ctx.allowedPropertyIds.includes(building.propertyId)) {
      throw new ForbiddenError("Building is outside your authorized scope");
    }

    const duplicate = await tx.building.findUnique({
      where: {
        propertyId_name: {
          propertyId: building.propertyId,
          name: parsed.name,
        },
      },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== building.id) {
      throw new ConflictError(`Building "${parsed.name}" already exists.`);
    }

    const updated = await tx.building.update({
      where: { id: building.id },
      data: { name: parsed.name },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BUILDING_RENAMED",
      entityType: "Building",
      entityId: building.id,
      summary: `Renamed building "${building.name}" to "${updated.name}".`,
    });

    return updated;
  });
}

export async function createFloor(ctx: StaffContext, input: CreateFloorInput) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  const parsed = createFloorSchema.parse(input);

  return db.$transaction(async (tx) => {
    const building = await tx.building.findUnique({
      where: { id: parsed.buildingId },
      include: {
        property: { select: { organizationId: true, archivedAt: true } },
      },
    });

    if (
      !building ||
      building.property.organizationId !== ctx.organization.id ||
      building.property.archivedAt !== null
    ) {
      throw new NotFoundError("Building not found");
    }

    if (!ctx.allowedPropertyIds.includes(building.propertyId)) {
      throw new ForbiddenError("Building is outside your authorized scope");
    }

    const existingLevel = await tx.floor.findUnique({
      where: {
        buildingId_level: {
          buildingId: building.id,
          level: parsed.level,
        },
      },
      select: { id: true },
    });
    if (existingLevel) {
      throw new ConflictError(
        `Floor level ${parsed.level} already exists in ${building.name}.`,
      );
    }

    const floor = await tx.floor.create({
      data: {
        buildingId: building.id,
        name: parsed.name,
        level: parsed.level,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "FLOOR_CREATED",
      entityType: "Floor",
      entityId: floor.id,
      summary: `Added floor "${floor.name}" (level ${floor.level}) to ${building.name}.`,
    });

    return floor;
  });
}

export async function renameFloor(
  ctx: StaffContext,
  input: { floorId: string; name: string },
) {
  if (!hasStaffCapability(ctx.role, "property:manage")) {
    throw new ForbiddenError("Property management access required");
  }

  const parsed = renameFloorSchema.parse(input);

  return db.$transaction(async (tx) => {
    const floor = await tx.floor.findUnique({
      where: { id: parsed.floorId },
      include: {
        building: {
          include: {
            property: { select: { organizationId: true, archivedAt: true } },
          },
        },
      },
    });

    if (
      !floor ||
      floor.building.property.organizationId !== ctx.organization.id ||
      floor.building.property.archivedAt !== null
    ) {
      throw new NotFoundError("Floor not found");
    }

    if (!ctx.allowedPropertyIds.includes(floor.building.propertyId)) {
      throw new ForbiddenError("Floor is outside your authorized scope");
    }

    const updated = await tx.floor.update({
      where: { id: floor.id },
      data: { name: parsed.name },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "FLOOR_RENAMED",
      entityType: "Floor",
      entityId: floor.id,
      summary: `Renamed floor "${floor.name}" to "${updated.name}".`,
    });

    return updated;
  });
}
