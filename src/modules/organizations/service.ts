import { MembershipStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  updateOrganizationSchema,
  type UpdateOrganizationInput,
} from "@/lib/validations/properties";

export async function getOrganizationDetails(ctx: StaffContext) {
  if (ctx.role !== "OWNER") {
    throw new ForbiddenError("Only owners can view organization settings");
  }

  const [bedCount, activeStaffCount, propertyCount, recentAuditLogs] =
    await Promise.all([
      db.bed.count({
        where: {
          archivedAt: null,
          property: {
            organizationId: ctx.organization.id,
            archivedAt: null,
          },
        },
      }),
      db.membership.count({
        where: {
          organizationId: ctx.organization.id,
          status: MembershipStatus.ACTIVE,
        },
      }),
      db.property.count({
        where: {
          organizationId: ctx.organization.id,
          archivedAt: null,
        },
      }),
      db.auditLog.findMany({
        where: { organizationId: ctx.organization.id },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: {
          actor: { select: { name: true, email: true } },
        },
      }),
    ]);

  return {
    organization: ctx.organization,
    bedCount,
    activeStaffCount,
    propertyCount,
    recentAuditLogs,
  };
}

export async function updateOrganization(
  ctx: StaffContext,
  input: UpdateOrganizationInput,
) {
  if (ctx.role !== "OWNER") {
    throw new ForbiddenError("Only owners can update organization settings");
  }

  const parsed = updateOrganizationSchema.parse(input);

  return db.$transaction(async (tx) => {
    const updated = await tx.organization.update({
      where: { id: ctx.organization.id },
      data: {
        name: parsed.name,
        mode: parsed.mode,
        timezone: parsed.timezone,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "ORGANIZATION_UPDATED",
      entityType: "Organization",
      entityId: ctx.organization.id,
      summary: `Updated organization "${updated.name}" (${updated.mode}, ${updated.timezone}).`,
    });

    return updated;
  });
}
