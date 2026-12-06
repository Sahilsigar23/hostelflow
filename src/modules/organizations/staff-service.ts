import { createHash, randomBytes } from "node:crypto";
import { MembershipStatus, StaffRole } from "@prisma/client";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  acceptInviteSchema,
  inviteStaffSchema,
  updateStaffAccessSchema,
  type AcceptInviteInput,
  type InviteStaffInput,
  type UpdateStaffAccessInput,
} from "@/lib/validations/properties";
import { ConflictError } from "@/modules/auth/service";

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function listStaffAndInvitations(
  ctx: StaffContext,
  options?: { search?: string },
) {
  if (!hasStaffCapability(ctx.role, "staff:manage")) {
    throw new ForbiddenError("Staff management access required");
  }

  const search = options?.search?.trim().toLowerCase();

  const [memberships, pendingInvitations, assignableProperties] =
    await Promise.all([
      db.membership.findMany({
        where: {
          organizationId: ctx.organization.id,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              sessionVersion: true,
              assignments: {
                where: {
                  property: {
                    organizationId: ctx.organization.id,
                    archivedAt: null,
                  },
                },
                include: {
                  property: {
                    select: { id: true, name: true },
                  },
                },
              },
            },
          },
        },
        orderBy: [{ status: "asc" }, { role: "asc" }, { createdAt: "asc" }],
      }),
      db.invitation.findMany({
        where: {
          organizationId: ctx.organization.id,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        include: {
          properties: {
            include: {
              property: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.property.findMany({
        where: {
          organizationId: ctx.organization.id,
          archivedAt: null,
          ...(ctx.role === StaffRole.OWNER
            ? {}
            : { id: { in: ctx.allowedPropertyIds } }),
        },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

  const filteredMembers = search
    ? memberships.filter(
        (m) =>
          (m.user.name ?? "").toLowerCase().includes(search) ||
          (m.user.email ?? "").toLowerCase().includes(search) ||
          m.role.toLowerCase().includes(search),
      )
    : memberships;

  return {
    memberships: filteredMembers,
    pendingInvitations,
    assignableProperties,
  };
}

export async function createStaffInvitation(
  ctx: StaffContext,
  input: InviteStaffInput,
): Promise<{
  invitationId: string;
  rawToken: string;
  expiresAt: Date;
}> {
  if (!hasStaffCapability(ctx.role, "staff:manage")) {
    throw new ForbiddenError("Staff management access required");
  }

  const parsed = inviteStaffSchema.parse(input);
  const uniquePropertyIds = Array.from(new Set(parsed.propertyIds));

  for (const propId of uniquePropertyIds) {
    if (!ctx.allowedPropertyIds.includes(propId)) {
      throw new ForbiddenError(
        "Cannot invite staff to a property outside your authorized scope",
      );
    }
  }

  const validProperties = await db.property.findMany({
    where: {
      id: { in: uniquePropertyIds },
      organizationId: ctx.organization.id,
      archivedAt: null,
    },
    select: { id: true, name: true },
  });

  if (validProperties.length !== uniquePropertyIds.length) {
    throw new NotFoundError("One or more selected properties do not exist");
  }

  const existingMember = await db.membership.findFirst({
    where: {
      organizationId: ctx.organization.id,
      status: MembershipStatus.ACTIVE,
      user: { email: parsed.email },
    },
    select: { id: true },
  });

  if (existingMember) {
    throw new ConflictError(
      `${parsed.email} already has an active membership in this organization.`,
    );
  }

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return db.$transaction(async (tx) => {
    await tx.invitation.deleteMany({
      where: {
        organizationId: ctx.organization.id,
        email: parsed.email,
        acceptedAt: null,
      },
    });

    const invitation = await tx.invitation.create({
      data: {
        organizationId: ctx.organization.id,
        email: parsed.email,
        role: parsed.role,
        tokenHash,
        expiresAt,
        properties: {
          create: validProperties.map((p) => ({ propertyId: p.id })),
        },
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "STAFF_INVITED",
      entityType: "Invitation",
      entityId: invitation.id,
      summary: `Invited ${parsed.email} as ${parsed.role} for ${validProperties.map((p) => p.name).join(", ")}.`,
    });

    return {
      invitationId: invitation.id,
      rawToken,
      expiresAt,
    };
  });
}

export async function getInvitationPreview(rawToken: string) {
  if (!rawToken || rawToken.trim().length < 16) {
    return null;
  }

  const tokenHash = hashToken(rawToken.trim());
  const invitation = await db.invitation.findUnique({
    where: { tokenHash },
    include: {
      organization: { select: { id: true, name: true, archivedAt: true } },
      properties: {
        include: {
          property: { select: { name: true, city: true, archivedAt: true } },
        },
      },
    },
  });

  if (
    !invitation ||
    invitation.acceptedAt !== null ||
    invitation.expiresAt <= new Date() ||
    invitation.organization.archivedAt !== null
  ) {
    return null;
  }

  return {
    email: invitation.email,
    role: invitation.role,
    organizationName: invitation.organization.name,
    expiresAt: invitation.expiresAt,
    propertyNames: invitation.properties
      .filter((p) => p.property.archivedAt === null)
      .map((p) => `${p.property.name} (${p.property.city})`),
  };
}

export async function acceptStaffInvitation(input: AcceptInviteInput) {
  const parsed = acceptInviteSchema.parse(input);
  const tokenHash = hashToken(parsed.token);
  const passwordHash = await hashPassword(parsed.password);

  return db.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { tokenHash },
      include: {
        organization: { select: { id: true, name: true, archivedAt: true } },
        properties: {
          include: {
            property: { select: { id: true, archivedAt: true } },
          },
        },
      },
    });

    if (!invitation || invitation.organization.archivedAt !== null) {
      throw new NotFoundError("Invitation link is invalid");
    }
    if (invitation.acceptedAt !== null) {
      throw new ConflictError("This invitation has already been accepted");
    }
    if (invitation.expiresAt <= new Date()) {
      throw new ConflictError("This invitation link has expired");
    }

    const existingUser = await tx.user.findUnique({
      where: { email: invitation.email },
      select: { id: true, name: true, passwordHash: true },
    });

    const user = existingUser
      ? await tx.user.update({
          where: { id: existingUser.id },
          data: {
            name: existingUser.name ?? parsed.fullName,
            passwordHash: existingUser.passwordHash ?? passwordHash,
            emailVerified: new Date(),
          },
        })
      : await tx.user.create({
          data: {
            name: parsed.fullName,
            email: invitation.email,
            passwordHash,
            emailVerified: new Date(),
          },
        });

    await tx.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: invitation.organizationId,
          userId: user.id,
        },
      },
      update: {
        role: invitation.role,
        status: MembershipStatus.ACTIVE,
      },
      create: {
        organizationId: invitation.organizationId,
        userId: user.id,
        role: invitation.role,
        status: MembershipStatus.ACTIVE,
      },
    });

    const activePropertyIds = invitation.properties
      .filter((p) => p.property.archivedAt === null)
      .map((p) => p.property.id);

    if (activePropertyIds.length > 0) {
      await tx.propertyAssignment.createMany({
        data: activePropertyIds.map((propertyId) => ({
          propertyId,
          userId: user.id,
        })),
        skipDuplicates: true,
      });
    }

    await tx.invitation.update({
      where: { id: invitation.id },
      data: { acceptedAt: new Date() },
    });

    await writeAuditLog(tx, {
      organizationId: invitation.organizationId,
      actorId: user.id,
      action: "STAFF_INVITE_ACCEPTED",
      entityType: "Membership",
      entityId: `${invitation.organizationId}:${user.id}`,
      summary: `${invitation.email} accepted ${invitation.role} invitation.`,
    });

    return {
      userId: user.id,
      email: invitation.email,
      organizationName: invitation.organization.name,
    };
  });
}

export async function updateStaffAccess(
  ctx: StaffContext,
  input: UpdateStaffAccessInput,
) {
  if (!hasStaffCapability(ctx.role, "staff:manage")) {
    throw new ForbiddenError("Staff management access required");
  }

  const parsed = updateStaffAccessSchema.parse(input);
  const uniquePropertyIds = Array.from(new Set(parsed.propertyIds));

  for (const propId of uniquePropertyIds) {
    if (!ctx.allowedPropertyIds.includes(propId)) {
      throw new ForbiddenError(
        "Cannot assign a property outside your authorized scope",
      );
    }
  }

  return db.$transaction(async (tx) => {
    const membership = await tx.membership.findFirst({
      where: {
        id: parsed.membershipId,
        organizationId: ctx.organization.id,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            assignments: {
              where: { property: { organizationId: ctx.organization.id } },
              select: { propertyId: true },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new NotFoundError("Staff member not found");
    }

    if (membership.role === StaffRole.OWNER) {
      throw new ForbiddenError("Owner role and access cannot be modified here");
    }

    if (ctx.role !== StaffRole.OWNER && membership.role !== parsed.role) {
      throw new ForbiddenError("Only owners can change staff roles");
    }

    if (ctx.role !== StaffRole.OWNER) {
      const hasOutsideAssignment = membership.user.assignments.some(
        (a) => !ctx.allowedPropertyIds.includes(a.propertyId),
      );
      if (hasOutsideAssignment) {
        throw new ForbiddenError(
          "Cannot modify staff assigned to properties outside your scope",
        );
      }
    }

    const validProps = await tx.property.findMany({
      where: {
        id: { in: uniquePropertyIds },
        organizationId: ctx.organization.id,
        archivedAt: null,
      },
      select: { id: true },
    });

    if (validProps.length !== uniquePropertyIds.length) {
      throw new NotFoundError("One or more selected properties do not exist");
    }

    await tx.membership.update({
      where: { id: membership.id },
      data: { role: parsed.role },
    });

    await tx.propertyAssignment.deleteMany({
      where: {
        userId: membership.userId,
        property: {
          organizationId: ctx.organization.id,
          ...(ctx.role === StaffRole.OWNER
            ? {}
            : { id: { in: ctx.allowedPropertyIds } }),
        },
      },
    });

    if (validProps.length > 0) {
      await tx.propertyAssignment.createMany({
        data: validProps.map((p) => ({
          propertyId: p.id,
          userId: membership.userId,
        })),
        skipDuplicates: true,
      });
    }

    await tx.user.update({
      where: { id: membership.userId },
      data: { sessionVersion: { increment: 1 } },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "STAFF_ACCESS_UPDATED",
      entityType: "Membership",
      entityId: membership.id,
      summary: `Updated ${membership.user.email ?? membership.userId} to ${parsed.role} with ${validProps.length} property assignment(s).`,
    });
  });
}

export async function revokeStaffMember(
  ctx: StaffContext,
  membershipId: string,
) {
  if (!hasStaffCapability(ctx.role, "staff:manage")) {
    throw new ForbiddenError("Staff management access required");
  }

  return db.$transaction(async (tx) => {
    const membership = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId: ctx.organization.id,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            assignments: {
              where: { property: { organizationId: ctx.organization.id } },
              select: { propertyId: true },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new NotFoundError("Staff member not found");
    }
    if (membership.userId === ctx.user.id) {
      throw new ForbiddenError("You cannot revoke your own membership");
    }
    if (membership.role === StaffRole.OWNER) {
      throw new ForbiddenError("Owner memberships cannot be revoked");
    }

    if (ctx.role !== StaffRole.OWNER) {
      const hasOutsideAssignment = membership.user.assignments.some(
        (a) => !ctx.allowedPropertyIds.includes(a.propertyId),
      );
      if (hasOutsideAssignment) {
        throw new ForbiddenError(
          "Cannot revoke staff assigned to properties outside your scope",
        );
      }
    }

    const updated = await tx.membership.update({
      where: { id: membership.id },
      data: { status: MembershipStatus.REVOKED },
    });

    await tx.user.update({
      where: { id: membership.userId },
      data: { sessionVersion: { increment: 1 } },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "STAFF_REVOKED",
      entityType: "Membership",
      entityId: membership.id,
      summary: `Revoked access and invalidated active sessions for ${membership.user.email ?? membership.userId}.`,
    });

    return updated;
  });
}

export async function reactivateStaffMember(
  ctx: StaffContext,
  membershipId: string,
) {
  if (!hasStaffCapability(ctx.role, "staff:manage")) {
    throw new ForbiddenError("Staff management access required");
  }

  return db.$transaction(async (tx) => {
    const membership = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId: ctx.organization.id,
      },
      include: {
        user: { select: { id: true, email: true } },
      },
    });

    if (!membership) {
      throw new NotFoundError("Staff member not found");
    }
    if (membership.role === StaffRole.OWNER && ctx.role !== StaffRole.OWNER) {
      throw new ForbiddenError("Only owners can manage owner memberships");
    }

    const updated = await tx.membership.update({
      where: { id: membership.id },
      data: { status: MembershipStatus.ACTIVE },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "STAFF_REACTIVATED",
      entityType: "Membership",
      entityId: membership.id,
      summary: `Reactivated staff access for ${membership.user.email ?? membership.userId}.`,
    });

    return updated;
  });
}
