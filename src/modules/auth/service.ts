import crypto from "node:crypto";
import { MembershipStatus, PlanTier, StaffRole } from "@prisma/client";
import { isEmailVerificationRequired } from "@/lib/auth/policy";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { dispatchVerificationEmail } from "@/lib/email/mailer";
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

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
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
  options?: { requireEmailVerification?: boolean },
): Promise<{
  userId: string;
  organizationId: string;
  propertyId: string;
  requiresEmailVerification: boolean;
  emailDelivered: boolean;
  emailDeliveryError?: string;
  verificationPreviewUrl?: string;
}> {
  const parsed = signupSchema.parse(input);
  const requiresVerification =
    options?.requireEmailVerification ?? isEmailVerificationRequired();

  const existingUser = await db.user.findUnique({
    where: { email: parsed.email },
    select: { id: true },
  });
  if (existingUser) {
    throw new ConflictError("An account with this email already exists");
  }

  const passwordHash = await hashPassword(parsed.password);
  const slug = await generateUniqueSlug(parsed.organizationName);
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.fullName,
        email: parsed.email,
        passwordHash,
        emailVerified: requiresVerification ? null : new Date(),
      },
    });

    if (requiresVerification) {
      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    }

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

  let verificationPreviewUrl: string | undefined;
  let emailDelivered = false;
  let emailDeliveryError: string | undefined;

  if (requiresVerification) {
    const dispatched = await dispatchVerificationEmail({
      to: parsed.email,
      fullName: parsed.fullName,
      rawToken,
    });
    emailDelivered = dispatched.delivered;
    emailDeliveryError = dispatched.error;
    verificationPreviewUrl = dispatched.previewUrl;
  }

  return {
    ...created,
    requiresEmailVerification: requiresVerification,
    emailDelivered,
    emailDeliveryError,
    verificationPreviewUrl,
  };
}

export async function verifyEmailToken(rawToken: string): Promise<{
  email: string;
}> {
  const token = rawToken.trim();
  if (token.length < 32) {
    throw new ConflictError("Invalid or malformed verification token.");
  }

  const tokenHash = hashVerificationToken(token);
  const now = new Date();

  return db.$transaction(async (tx) => {
    const record = await tx.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            emailVerified: true,
          },
        },
      },
    });

    if (!record || !record.user.email) {
      throw new NotFoundError("Verification link is invalid.");
    }
    if (record.consumedAt !== null) {
      throw new ConflictError("This verification link has already been used.");
    }
    if (record.expiresAt <= now) {
      throw new ConflictError(
        "This verification link has expired. Request a new link.",
      );
    }

    await tx.emailVerificationToken.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });

    await tx.user.update({
      where: { id: record.userId },
      data: {
        emailVerified: record.user.emailVerified ?? now,
      },
    });

    return { email: record.user.email };
  });
}

export async function resendEmailVerification(emailInput: string): Promise<{
  sent: boolean;
  delivered: boolean;
  previewUrl?: string;
  error?: string;
}> {
  const email = emailInput.trim().toLowerCase();
  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
    },
  });

  if (!user || !user.email || user.emailVerified !== null) {
    return { sent: false, delivered: false };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await db.$transaction(async (tx) => {
    await tx.emailVerificationToken.updateMany({
      where: {
        userId: user.id,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });

    await tx.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  const dispatched = await dispatchVerificationEmail({
    to: user.email,
    fullName: user.name ?? user.email,
    rawToken,
  });

  return {
    sent: true,
    delivered: dispatched.delivered,
    previewUrl: dispatched.previewUrl,
    error: dispatched.error,
  };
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
