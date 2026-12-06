import { StaffRole } from "@prisma/client";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  resolveResidentContextForUser,
  resolveStaffContextForUser,
  UnauthorizedError,
  type AuthenticatedUser,
  type ResidentContext,
  type StaffCapability,
  type StaffContext,
} from "@/lib/permissions/guards";

export * from "@/lib/permissions/guards";

/**
 * Validates the Auth.js JWT session against User.sessionVersion in PostgreSQL.
 * Returns null if unauthenticated, deleted, or session-revoked.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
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
