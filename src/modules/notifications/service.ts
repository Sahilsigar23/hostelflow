import { InvoiceStatus, ResidentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  createAnnouncementSchema,
  generateDueRemindersSchema,
  type CreateAnnouncementInput,
} from "@/lib/validations/operations";

export async function listScopedAnnouncementsAndReminders(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "announcements:write")) {
    throw new ForbiddenError("Announcement management permission required");
  }

  const [announcements, properties, dueInvoices] = await Promise.all([
    db.announcement.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
      },
      include: {
        property: { select: { id: true, name: true } },
        author: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.property.findMany({
      where: {
        organizationId: ctx.organization.id,
        id: { in: ctx.allowedPropertyIds },
        archivedAt: null,
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
      },
      select: {
        id: true,
        propertyId: true,
        resident: { select: { userId: true } },
      },
    }),
  ]);

  const portalDueByProperty = new Map<string, number>();
  for (const inv of dueInvoices) {
    if (!inv.resident.userId) continue;
    portalDueByProperty.set(
      inv.propertyId,
      (portalDueByProperty.get(inv.propertyId) ?? 0) + 1,
    );
  }

  return {
    properties: properties.map((p) => ({
      id: p.id,
      name: p.name,
      portalDueCount: portalDueByProperty.get(p.id) ?? 0,
    })),
    announcements: announcements.map((a) => ({
      id: a.id,
      propertyId: a.propertyId,
      propertyName: a.property.name,
      title: a.title,
      body: a.body,
      authorName: a.author?.name ?? a.author?.email ?? "Management",
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

export async function createPropertyAnnouncement(
  ctx: StaffContext,
  input: CreateAnnouncementInput,
) {
  if (!hasStaffCapability(ctx.role, "announcements:write")) {
    throw new ForbiddenError("Announcement permission required");
  }

  const parsed = createAnnouncementSchema.parse(input);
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
      throw new NotFoundError("Property not found");
    }

    const announcement = await tx.announcement.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        authorId: ctx.user.id,
        title: parsed.title,
        body: parsed.body,
      },
    });

    let notifiedCount = 0;
    if (parsed.notifyResidents) {
      const residents = await tx.resident.findMany({
        where: {
          organizationId: ctx.organization.id,
          propertyId: property.id,
          userId: { not: null },
          status: { in: [ResidentStatus.ACTIVE, ResidentStatus.NOTICE] },
        },
        select: { userId: true },
      });

      const payload = residents
        .filter((r): r is { userId: string } => Boolean(r.userId))
        .map((r) => ({
          userId: r.userId,
          title: `[${property.name}] ${announcement.title}`,
          body: announcement.body,
          dedupeKey: `announcement-${announcement.id}-${r.userId}`,
        }));

      if (payload.length > 0) {
        const created = await tx.notification.createMany({
          data: payload,
          skipDuplicates: true,
        });
        notifiedCount = created.count;
      }
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "ANNOUNCEMENT_PUBLISHED",
      entityType: "Announcement",
      entityId: announcement.id,
      summary: `Published announcement "${announcement.title}" in ${property.name} (${notifiedCount} portal notification(s)).`,
    });

    return { announcement, notifiedCount };
  });
}

/**
 * Generates idempotent in-app rent due notifications for portal-enabled residents
 * in a property. Safe against repeated runs via (userId, dedupeKey) uniqueness.
 */
export async function generateDueRentNotifications(
  ctx: StaffContext,
  input: { propertyId: string },
) {
  if (!hasStaffCapability(ctx.role, "announcements:write")) {
    throw new ForbiddenError("Announcement and reminder permission required");
  }

  const parsed = generateDueRemindersSchema.parse(input);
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
      throw new NotFoundError("Property not found");
    }

    const openInvoices = await tx.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
      },
      include: {
        resident: { select: { userId: true } },
      },
    });

    const notifications = openInvoices
      .filter((inv) => Boolean(inv.resident.userId))
      .map((inv) => ({
        userId: inv.resident.userId as string,
        title: `Rent Reminder: ${inv.number}`,
        body: `Invoice ${inv.number} (${formatINR(inv.total.toString())}, ${inv.status}) is open in ${property.name}.`,
        dedupeKey: `due-reminder-${inv.id}-${inv.status}`,
      }));

    let createdCount = 0;
    if (notifications.length > 0) {
      const res = await tx.notification.createMany({
        data: notifications,
        skipDuplicates: true,
      });
      createdCount = res.count;
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "DUE_REMINDERS_SENT",
      entityType: "Property",
      entityId: property.id,
      summary: `Triggered rent reminders for ${property.name}: ${createdCount} new notification(s).`,
    });

    return {
      createdCount,
      skippedCount: notifications.length - createdCount,
    };
  });
}
