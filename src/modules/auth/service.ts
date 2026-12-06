import { MembershipStatus, PlanTier, StaffRole } from "@prisma/client";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import { signupSchema, type SignupInput } from "@/lib/validations/auth";

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "hostel-org";
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  const existing = await db.organization.findUnique({
    where: { slug: base },
    select: { id: true },
  });
  if (!existing) {
    return base;
  }
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

export async function registerOwnerWithOrganization(
  input: SignupInput,
): Promise<{
  userId: string;
  organizationId: string;
  propertyId: string;
}> {
  const parsed = signupSchema.parse(input);

  const existingUser = await db.user.findUnique({
    where: { email: parsed.email },
    select: { id: true },
  });
  if (existingUser) {
    throw new ConflictError("An account with this email already exists");
  }

  const passwordHash = await hashPassword(parsed.password);
  const slug = await generateUniqueSlug(parsed.organizationName);

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.fullName,
        email: parsed.email,
        passwordHash,
      },
    });

    const organization = await tx.organization.create({
      data: {
        name: parsed.organizationName,
        slug,
        mode: parsed.mode,
        plan: PlanTier.FREE,
        bedQuota: 10,
        timezone: "Asia/Kolkata",
      },
    });

    await tx.membership.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        role: StaffRole.OWNER,
        status: MembershipStatus.ACTIVE,
      },
    });

    const property = await tx.property.create({
      data: {
        organizationId: organization.id,
        name: parsed.propertyName,
        addressLine: "Address pending update",
        city: parsed.city,
        state: parsed.state,
        postalCode: parsed.postalCode,
        billingDay: 1,
        noticePeriodDays: 30,
        defaultDeposit: "10000.00",
      },
    });

    await writeAuditLog(tx, {
      organizationId: organization.id,
      actorId: user.id,
      action: "OWNER_SIGNUP",
      entityType: "Organization",
      entityId: organization.id,
      summary: `Registered ${organization.name} with initial property ${property.name}.`,
    });

    return {
      userId: user.id,
      organizationId: organization.id,
      propertyId: property.id,
    };
  });
}

export async function revokeUserSessions(
  actor: StaffContext,
  targetUserId: string,
): Promise<{ sessionVersion: number }> {
  if (
    actor.role !== StaffRole.OWNER &&
    actor.role !== StaffRole.ADMINISTRATOR
  ) {
    throw new ForbiddenError(
      "Only owners or administrators can revoke sessions",
    );
  }

  const targetMembership = await db.membership.findUnique({
    where: {
      organizationId_userId: {
        organizationId: actor.organization.id,
        userId: targetUserId,
      },
    },
    select: { id: true, role: true },
  });

  if (!targetMembership) {
    throw new NotFoundError("Staff member not found in your organization");
  }

  if (
    actor.role === StaffRole.ADMINISTRATOR &&
    targetMembership.role === StaffRole.OWNER
  ) {
    throw new ForbiddenError("Administrators cannot revoke owner sessions");
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: {
        sessionVersion: { increment: 1 },
      },
      select: { sessionVersion: true },
    });

    await writeAuditLog(tx, {
      organizationId: actor.organization.id,
      actorId: actor.user.id,
      action: "USER_SESSIONS_REVOKED",
      entityType: "User",
      entityId: targetUserId,
      summary: `Revoked active sessions for user ${targetUserId} (version ${updated.sessionVersion}).`,
    });

    return updated;
  });
}
