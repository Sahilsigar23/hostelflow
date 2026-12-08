import {
  AllocationStatus,
  BedStatus,
  DocumentVerification,
  ResidentStatus,
} from "@prisma/client";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { validateResidentDocumentBuffer } from "@/lib/files/validation";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  addResidentDocumentSchema,
  createResidentSchema,
  enablePortalSchema,
  updateResidentSchema,
  verifyDocumentSchema,
  type AddResidentDocumentInput,
  type CreateResidentInput,
  type EnablePortalInput,
  type UpdateResidentInput,
  type VerifyDocumentInput,
} from "@/lib/validations/residents";
import { ConflictError } from "@/modules/auth/service";

export async function listScopedResidents(
  ctx: StaffContext,
  options?: { propertyId?: string },
) {
  if (!hasStaffCapability(ctx.role, "residents:read")) {
    throw new ForbiddenError("Resident read permission required");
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

  const [residents, properties] = await Promise.all([
    db.resident.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: targetPropertyIds },
        property: { archivedAt: null },
      },
      include: {
        property: { select: { id: true, name: true } },
        emergencyContact: true,
        documents: { orderBy: { createdAt: "desc" } },
        allocations: {
          where: {
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          include: {
            bed: {
              include: {
                room: { select: { number: true } },
              },
            },
          },
          take: 1,
        },
        deposit: { select: { amount: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    db.property.findMany({
      where: {
        organizationId: ctx.organization.id,
        id: { in: targetPropertyIds },
        archivedAt: null,
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    properties,
    residents: residents.map((r) => {
      const openAlloc = r.allocations[0] ?? null;
      return {
        id: r.id,
        propertyId: r.propertyId,
        propertyName: r.property.name,
        firstName: r.firstName,
        lastName: r.lastName,
        email: r.email,
        phone: r.phone,
        status: r.status,
        agreementStatus: r.agreementStatus,
        hasPortalAccess: Boolean(r.userId),
        documentsCount: r.documents.length,
        verifiedDocumentsCount: r.documents.filter(
          (d) => d.status === DocumentVerification.VERIFIED,
        ).length,
        currentBedCode: openAlloc ? openAlloc.bed.code : null,
        currentRoomNumber: openAlloc ? openAlloc.bed.room.number : null,
        currentAllocationStatus: openAlloc ? openAlloc.status : null,
        monthlyRent: openAlloc ? openAlloc.monthlyRent.toString() : null,
        depositAmount: r.deposit ? r.deposit.amount.toString() : "0.00",
      };
    }),
  };
}

export async function getScopedResidentDetail(
  ctx: StaffContext,
  residentId: string,
) {
  if (!hasStaffCapability(ctx.role, "residents:read")) {
    throw new ForbiddenError("Resident read permission required");
  }

  const resident = await db.resident.findFirst({
    where: {
      id: residentId,
      organizationId: ctx.organization.id,
    },
    include: {
      property: true,
      emergencyContact: true,
      documents: { orderBy: { createdAt: "desc" } },
      deposit: true,
      allocations: {
        orderBy: { createdAt: "desc" },
        include: {
          checkIn: true,
          bed: {
            include: {
              room: {
                include: {
                  floor: { include: { building: true } },
                  roomType: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!resident) {
    throw new NotFoundError("Resident not found");
  }

  if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
    throw new ForbiddenError(
      "Resident is outside your authorized property scope",
    );
  }

  const sellableBeds = await db.bed.findMany({
    where: {
      propertyId: { in: ctx.allowedPropertyIds },
      archivedAt: null,
      status: { not: BedStatus.MAINTENANCE },
      property: { archivedAt: null },
      room: { archivedAt: null },
      allocations: {
        none: {
          status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        },
      },
    },
    include: {
      property: { select: { id: true, name: true } },
      room: {
        select: {
          number: true,
          roomType: { select: { name: true } },
        },
      },
    },
    orderBy: [{ property: { name: "asc" } }, { code: "asc" }],
  });

  return {
    resident: {
      id: resident.id,
      propertyId: resident.propertyId,
      propertyName: resident.property.name,
      firstName: resident.firstName,
      lastName: resident.lastName,
      email: resident.email,
      phone: resident.phone,
      status: resident.status,
      agreementStatus: resident.agreementStatus,
      hasPortalAccess: Boolean(resident.userId),
      depositAmount: resident.deposit
        ? resident.deposit.amount.toString()
        : "0.00",
      emergencyContact: resident.emergencyContact
        ? {
            name: resident.emergencyContact.name,
            phone: resident.emergencyContact.phone,
            relationship: resident.emergencyContact.relationship,
          }
        : null,
      documents: resident.documents.map((d) => ({
        id: d.id,
        documentType: d.documentType,
        lastFour: d.lastFour,
        fileName: d.fileName,
        mimeType: d.mimeType,
        byteSize: d.byteSize,
        hasFile: Boolean(d.fileName),
        status: d.status,
        createdAt: d.createdAt.toISOString(),
      })),
      allocations: resident.allocations.map((a) => ({
        id: a.id,
        bedId: a.bedId,
        bedCode: a.bed.code,
        roomNumber: a.bed.room.number,
        roomTypeName: a.bed.room.roomType.name,
        buildingName: a.bed.room.floor.building.name,
        floorName: a.bed.room.floor.name,
        status: a.status,
        startDate: a.startDate.toISOString().slice(0, 10),
        endDate: a.endDate ? a.endDate.toISOString().slice(0, 10) : null,
        monthlyRent: a.monthlyRent.toString(),
        reason: a.reason,
        checkedInAt: a.checkIn ? a.checkIn.checkedInAt.toISOString() : null,
        rulesAcknowledged: a.checkIn ? a.checkIn.rulesAcknowledged : false,
      })),
    },
    sellableBeds: sellableBeds.map((b) => ({
      id: b.id,
      propertyId: b.propertyId,
      propertyName: b.property.name,
      code: b.code,
      roomNumber: b.room.number,
      roomTypeName: b.room.roomType.name,
      monthlyRent: b.monthlyRent.toString(),
    })),
  };
}

export async function createResidentWithOnboarding(
  ctx: StaffContext,
  input: CreateResidentInput,
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsed = createResidentSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const passwordHash = parsed.portalPassword
    ? await hashPassword(parsed.portalPassword)
    : null;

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

    const existingResident = await tx.resident.findUnique({
      where: {
        organizationId_email: {
          organizationId: ctx.organization.id,
          email: parsed.email,
        },
      },
      select: { id: true },
    });
    if (existingResident) {
      throw new ConflictError(
        `A resident profile for ${parsed.email} already exists. Open their profile to resume onboarding.`,
      );
    }

    let linkedUserId: string | null = null;
    if (passwordHash) {
      const existingUser = await tx.user.findUnique({
        where: { email: parsed.email },
        select: { id: true, residentProfile: { select: { id: true } } },
      });
      if (existingUser) {
        if (existingUser.residentProfile) {
          throw new ConflictError(
            `${parsed.email} is already linked to another resident portal.`,
          );
        }
        linkedUserId = existingUser.id;
      } else {
        const createdUser = await tx.user.create({
          data: {
            name: `${parsed.firstName} ${parsed.lastName}`,
            email: parsed.email,
            passwordHash,
            emailVerified: new Date(),
          },
        });
        linkedUserId = createdUser.id;
      }
    }

    const resident = await tx.resident.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        userId: linkedUserId,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        email: parsed.email,
        phone: parsed.phone,
        status: ResidentStatus.PROSPECT,
        agreementStatus: parsed.agreementStatus,
        emergencyContact: {
          create: {
            name: parsed.emergencyName,
            phone: parsed.emergencyPhone,
            relationship: parsed.emergencyRelationship,
          },
        },
        ...(parsed.documentType && parsed.documentLastFour
          ? {
              documents: {
                create: {
                  documentType: parsed.documentType,
                  lastFour: parsed.documentLastFour,
                  status: DocumentVerification.PENDING,
                },
              },
            }
          : {}),
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_ONBOARDED",
      entityType: "Resident",
      entityId: resident.id,
      summary: `Onboarded resident ${resident.firstName} ${resident.lastName} (${resident.email}) at ${property.name}.`,
    });

    return resident;
  });
}

export async function updateResidentProfile(
  ctx: StaffContext,
  input: UpdateResidentInput,
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsed = updateResidentSchema.parse(input);

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsed.residentId,
        organizationId: ctx.organization.id,
      },
      select: { id: true, propertyId: true },
    });

    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }

    const updated = await tx.resident.update({
      where: { id: resident.id },
      data: {
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        phone: parsed.phone,
        agreementStatus: parsed.agreementStatus,
        emergencyContact: {
          upsert: {
            create: {
              name: parsed.emergencyName,
              phone: parsed.emergencyPhone,
              relationship: parsed.emergencyRelationship,
            },
            update: {
              name: parsed.emergencyName,
              phone: parsed.emergencyPhone,
              relationship: parsed.emergencyRelationship,
            },
          },
        },
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_UPDATED",
      entityType: "Resident",
      entityId: resident.id,
      summary: `Updated profile & agreement (${parsed.agreementStatus}) for ${updated.firstName} ${updated.lastName}.`,
    });

    return updated;
  });
}

export async function addResidentDocument(
  ctx: StaffContext,
  input: AddResidentDocumentInput,
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsed = addResidentDocumentSchema.parse(input);

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsed.residentId,
        organizationId: ctx.organization.id,
      },
      select: { id: true, propertyId: true, firstName: true, lastName: true },
    });
    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }

    const doc = await tx.residentDocument.create({
      data: {
        residentId: resident.id,
        documentType: parsed.documentType,
        lastFour: parsed.lastFour,
        status: DocumentVerification.PENDING,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_DOCUMENT_ADDED",
      entityType: "ResidentDocument",
      entityId: doc.id,
      summary: `Recorded ${doc.documentType} (*${doc.lastFour}) metadata for ${resident.firstName} ${resident.lastName}.`,
    });

    return doc;
  });
}

export async function updateDocumentVerification(
  ctx: StaffContext,
  input: VerifyDocumentInput,
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsed = verifyDocumentSchema.parse(input);

  return db.$transaction(async (tx) => {
    const doc = await tx.residentDocument.findUnique({
      where: { id: parsed.documentId },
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
      },
    });

    if (!doc || doc.resident.organizationId !== ctx.organization.id) {
      throw new NotFoundError("Document record not found");
    }
    if (!ctx.allowedPropertyIds.includes(doc.resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }

    const updated = await tx.residentDocument.update({
      where: { id: doc.id },
      data: { status: parsed.status },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_DOCUMENT_VERIFIED",
      entityType: "ResidentDocument",
      entityId: doc.id,
      summary: `Marked ${doc.documentType} (*${doc.lastFour}) as ${parsed.status} for ${doc.resident.firstName} ${doc.resident.lastName}.`,
    });

    return updated;
  });
}

export async function enableResidentPortalAccess(
  ctx: StaffContext,
  input: EnablePortalInput,
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsed = enablePortalSchema.parse(input);
  const passwordHash = await hashPassword(parsed.password);

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsed.residentId,
        organizationId: ctx.organization.id,
      },
      select: {
        id: true,
        propertyId: true,
        userId: true,
        email: true,
        firstName: true,
        lastName: true,
      },
    });

    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }
    if (resident.userId) {
      throw new ConflictError("Resident portal login is already enabled.");
    }

    const existingUser = await tx.user.findUnique({
      where: { email: resident.email },
      select: { id: true, residentProfile: { select: { id: true } } },
    });

    let userId: string;
    if (existingUser) {
      if (existingUser.residentProfile) {
        throw new ConflictError(
          "This email is already linked to another resident.",
        );
      }
      const updatedUser = await tx.user.update({
        where: { id: existingUser.id },
        data: { passwordHash },
      });
      userId = updatedUser.id;
    } else {
      const created = await tx.user.create({
        data: {
          name: `${resident.firstName} ${resident.lastName}`,
          email: resident.email,
          passwordHash,
          emailVerified: new Date(),
        },
      });
      userId = created.id;
    }

    await tx.resident.update({
      where: { id: resident.id },
      data: { userId },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_PORTAL_ENABLED",
      entityType: "Resident",
      entityId: resident.id,
      summary: `Enabled portal login for ${resident.email}.`,
    });

    return { userId };
  });
}

export async function uploadPrivateResidentDocumentForStaff(
  ctx: StaffContext,
  input: {
    residentId: string;
    documentType: string;
    lastFour: string;
    fileName: string;
    claimedMimeType?: string | null;
    bytes: Uint8Array;
  },
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }

  const parsedMeta = addResidentDocumentSchema.parse({
    residentId: input.residentId,
    documentType: input.documentType,
    lastFour: input.lastFour,
  });

  const validatedFile = validateResidentDocumentBuffer({
    bytes: input.bytes,
    originalName: input.fileName,
    claimedMimeType: input.claimedMimeType,
  });

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsedMeta.residentId,
        organizationId: ctx.organization.id,
      },
      select: { id: true, propertyId: true, firstName: true, lastName: true },
    });
    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }

    const doc = await tx.residentDocument.create({
      data: {
        residentId: resident.id,
        documentType: parsedMeta.documentType,
        lastFour: parsedMeta.lastFour,
        fileName: validatedFile.fileName,
        mimeType: validatedFile.mimeType,
        byteSize: validatedFile.byteSize,
        sha256: validatedFile.sha256,
        uploadedByUserId: ctx.user.id,
        status: DocumentVerification.PENDING,
        blob: {
          create: {
            data: Buffer.from(input.bytes),
          },
        },
      },
      select: {
        id: true,
        documentType: true,
        lastFour: true,
        fileName: true,
        mimeType: true,
        byteSize: true,
        status: true,
        createdAt: true,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_DOCUMENT_UPLOADED",
      entityType: "ResidentDocument",
      entityId: doc.id,
      summary: `Uploaded private ${doc.documentType} (*${doc.lastFour}, ${doc.byteSize} bytes) for ${resident.firstName} ${resident.lastName}.`,
    });

    return doc;
  });
}

export async function getPrivateResidentDocumentForStaff(
  ctx: StaffContext,
  documentId: string,
) {
  if (!hasStaffCapability(ctx.role, "residents:read")) {
    throw new ForbiddenError("Resident read permission required");
  }

  const doc = await db.residentDocument.findUnique({
    where: { id: documentId },
    include: {
      resident: {
        select: { id: true, organizationId: true, propertyId: true },
      },
      blob: { select: { data: true } },
    },
  });

  if (!doc || doc.resident.organizationId !== ctx.organization.id) {
    throw new NotFoundError("Resident document not found");
  }
  if (!ctx.allowedPropertyIds.includes(doc.resident.propertyId)) {
    throw new ForbiddenError("Resident is outside your authorized scope");
  }
  if (!doc.blob || !doc.mimeType || !doc.fileName) {
    throw new NotFoundError(
      "No uploaded binary file is attached to this document",
    );
  }

  return {
    id: doc.id,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    bytes: doc.blob.data,
  };
}
