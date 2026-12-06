import {
  MembershipStatus,
  Prisma,
  StaffRole,
  type Organization,
  type Property,
  type Resident,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  hasStaffCapability,
  type StaffCapability,
} from "@/lib/permissions/capabilities";

export {
  getStaffCapabilities,
  hasStaffCapability,
  type StaffCapability,
} from "@/lib/permissions/capabilities";

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission for this action") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Resource not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  sessionVersion: number;
}

export interface StaffContext {
  user: AuthenticatedUser;
  organization: Organization;
  role: StaffRole;
  allowedProperties: Property[];
  allowedPropertyIds: string[];
}

export interface ResidentContext {
  user: AuthenticatedUser;
  organization: Organization;
  property: Property;
  resident: Resident;
}

export interface UserAccessSummary {
  user: AuthenticatedUser;
  staffMembership: {
    organization: Organization;
    role: StaffRole;
    allowedProperties: Property[];
  } | null;
  residentProfile:
    | (Resident & {
        organization: Organization;
        property: Property;
      })
    | null;
}

/**
 * Resolves staff membership and property scope strictly from PostgreSQL for a given user.
 */
export async function resolveStaffContextForUser(
  user: AuthenticatedUser,
  options?: {
    roles?: StaffRole[];
    capability?: StaffCapability;
    propertyId?: string;
    organizationId?: string;
  },
): Promise<StaffContext> {
  const membership = await db.membership.findFirst({
    where: {
      userId: user.id,
      status: MembershipStatus.ACTIVE,
      ...(options?.organizationId
        ? { organizationId: options.organizationId }
        : {}),
      organization: {
        archivedAt: null,
      },
    },
    include: {
      organization: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  if (!membership) {
    throw new ForbiddenError("No active staff membership found");
  }

  if (options?.roles && !options.roles.includes(membership.role)) {
    throw new ForbiddenError("Role does not permit this operation");
  }

  if (
    options?.capability &&
    !hasStaffCapability(membership.role, options.capability)
  ) {
    throw new ForbiddenError("Insufficient role permissions");
  }

  const allowedProperties =
    membership.role === StaffRole.OWNER
      ? await db.property.findMany({
          where: {
            organizationId: membership.organizationId,
            archivedAt: null,
          },
          orderBy: { name: "asc" },
        })
      : await db.property.findMany({
          where: {
            organizationId: membership.organizationId,
            archivedAt: null,
            assignments: {
              some: { userId: user.id },
            },
          },
          orderBy: { name: "asc" },
        });

  const allowedPropertyIds = allowedProperties.map((p) => p.id);

  if (options?.propertyId && !allowedPropertyIds.includes(options.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  return {
    user,
    organization: membership.organization,
    role: membership.role,
    allowedProperties,
    allowedPropertyIds,
  };
}

/**
 * Resolves the caller's single linked Resident record inside a non-archived org & property.
 * Never trusts client-supplied residentId or organizationId.
 */
export async function resolveResidentContextForUser(
  user: AuthenticatedUser,
): Promise<ResidentContext> {
  const resident = await db.resident.findUnique({
    where: { userId: user.id },
    include: {
      organization: true,
      property: true,
    },
  });

  if (
    !resident ||
    resident.organization.archivedAt !== null ||
    resident.property.archivedAt !== null
  ) {
    throw new ForbiddenError("No active resident portal access found");
  }

  return {
    user,
    organization: resident.organization,
    property: resident.property,
    resident,
  };
}

export async function getUserAccessSummary(
  user: AuthenticatedUser,
): Promise<UserAccessSummary> {
  let staffMembership: UserAccessSummary["staffMembership"] = null;
  try {
    const ctx = await resolveStaffContextForUser(user);
    staffMembership = {
      organization: ctx.organization,
      role: ctx.role,
      allowedProperties: ctx.allowedProperties,
    };
  } catch {
    staffMembership = null;
  }

  const resident = await db.resident.findUnique({
    where: { userId: user.id },
    include: {
      organization: true,
      property: true,
    },
  });

  const residentProfile =
    resident &&
    resident.organization.archivedAt === null &&
    resident.property.archivedAt === null
      ? resident
      : null;

  return {
    user,
    staffMembership,
    residentProfile,
  };
}

export async function writeAuditLog(
  tx: Prisma.TransactionClient | typeof db,
  entry: {
    organizationId: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      organizationId: entry.organizationId,
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
    },
  });
}
