import { StaffRole } from "@prisma/client";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasStaffCapability } from "@/lib/permissions/capabilities";
import {
  ForbiddenError,
  resolveResidentContextForUser as resolveBaseResidentContext,
  resolveStaffContextForUser as resolveBaseStaffContext,
  UnauthorizedError,
  type AuthenticatedUser,
  type ResidentContext,
  type StaffCapability,
  type StaffContext,
} from "@/lib/permissions/guards";

export {
  ForbiddenError,
  getStaffCapabilities,
  getUserAccessSummary,
  hasStaffCapability,
  NotFoundError,
  UnauthorizedError,
  writeAuditLog,
  type AuthenticatedUser,
  type ResidentContext,
  type StaffCapability,
  type StaffContext,
  type UserAccessSummary,
} from "@/lib/permissions/guards";

/**
 * Validates the Auth.js JWT session against User.sessionVersion in PostgreSQL.
 * Memoized per Next.js server request via React `cache()` so layouts and nested
 * Server Components share one verification query.
 */
export const getAuthenticatedUser = cache(
  async (): Promise<AuthenticatedUser | null> => {
    await connection();
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return null;
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        sessionVersion: true,
      },
    });

    if (!user || !user.email) {
      return null;
    }

    const tokenVersion = session.user.sessionVersion ?? 0;
    if (user.sessionVersion !== tokenVersion) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      sessionVersion: user.sessionVersion,
    };
  },
);

const loadBaseStaffContext = cache(
  async (
    userId: string,
    email: string,
    name: string | null,
    sessionVersion: number,
    organizationId?: string,
  ): Promise<StaffContext> =>
    resolveBaseStaffContext(
      { id: userId, email, name, sessionVersion },
      organizationId ? { organizationId } : undefined,
    ),
);

const loadBaseResidentContext = cache(
  async (
    userId: string,
    email: string,
    name: string | null,
    sessionVersion: number,
  ): Promise<ResidentContext> =>
    resolveBaseResidentContext({ id: userId, email, name, sessionVersion }),
);

export async function resolveStaffContextForUser(
  user: AuthenticatedUser,
  options?: {
    roles?: StaffRole[];
    capability?: StaffCapability;
    propertyId?: string;
    organizationId?: string;
  },
): Promise<StaffContext> {
  const ctx = await loadBaseStaffContext(
    user.id,
    user.email,
    user.name,
    user.sessionVersion,
    options?.organizationId,
  );

  if (options?.roles && !options.roles.includes(ctx.role)) {
    throw new ForbiddenError("Role does not permit this operation");
  }

  if (
    options?.capability &&
    !hasStaffCapability(ctx.role, options.capability)
  ) {
    throw new ForbiddenError("Insufficient role permissions");
  }

  if (
    options?.propertyId &&
    !ctx.allowedPropertyIds.includes(options.propertyId)
  ) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  return ctx;
}

export async function resolveResidentContextForUser(
  user: AuthenticatedUser,
): Promise<ResidentContext> {
  return loadBaseResidentContext(
    user.id,
    user.email,
    user.name,
    user.sessionVersion,
  );
}

export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

export async function requireStaffContext(options?: {
  roles?: StaffRole[];
  capability?: StaffCapability;
  propertyId?: string;
  organizationId?: string;
}): Promise<StaffContext> {
  const user = await requireUser();
  return resolveStaffContextForUser(user, options);
}

export async function requireResidentContext(): Promise<ResidentContext> {
  const user = await requireUser();
  return resolveResidentContextForUser(user);
}
