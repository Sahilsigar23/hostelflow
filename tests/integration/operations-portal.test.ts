import { TicketPriority, TicketStatus } from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import {
  createStaffTicket,
  listScopedTickets,
  updateTicketWorkflow,
} from "@/modules/maintenance/service";
import {
  createPropertyAnnouncement,
  generateDueRentNotifications,
} from "@/modules/notifications/service";
import {
  createResidentComplaint,
  getResidentInvoiceForPortal,
  getResidentPortalHome,
  listResidentComplaints,
  listResidentNoticesAndAlerts,
  markResidentNotificationRead,
  reopenResidentComplaint,
} from "@/modules/portal/service";

const createdTicketIds: string[] = [];
const createdAnnouncementIds: string[] = [];
const createdNotificationKeys: string[] = [];

afterAll(async () => {
  if (createdTicketIds.length > 0) {
    await db.ticketEvent.deleteMany({
      where: { ticketId: { in: createdTicketIds } },
    });
    await db.ticket.deleteMany({
      where: { id: { in: createdTicketIds } },
    });
  }
  if (createdAnnouncementIds.length > 0) {
    await db.announcement.deleteMany({
      where: { id: { in: createdAnnouncementIds } },
    });
  }
  if (createdNotificationKeys.length > 0) {
    await db.notification.deleteMany({
      where: { dedupeKey: { in: createdNotificationKeys } },
    });
  }
  await db.$disconnect();
});

async function getStaffCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveStaffContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

async function getResidentCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveResidentContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

describe("Phase 7 integration tests: maintenance lifecycle, notifications, and resident portal isolation", () => {
  test("RBAC denies maintenance access to ACCOUNTANT and blocks cross-property ticket creation", async () => {
    const accountantCtx = await getStaffCtx("accountant@aaravresidency.in");
    const adminCtx = await getStaffCtx("admin@aaravresidency.in");

    await expect(listScopedTickets(accountantCtx)).rejects.toThrow(
      ForbiddenError,
    );

    await expect(
      createStaffTicket(adminCtx, {
        propertyId: "prop_indiranagar",
        title: "Cross-property blocked ticket",
        description: "Should fail because Admin is Koramangala only.",
        priority: TicketPriority.LOW,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  test("Resident raises complaint -> Maintenance resolves -> Resident reopens -> Announcement + Deduplicated alerts", async () => {
    const ownerCtx = await getStaffCtx("owner@aaravresidency.in");
    const maintCtx = await getStaffCtx("maintenance@aaravresidency.in");
    const residentCtx = await getResidentCtx("resident1@aaravresidency.in");

    const home = await getResidentPortalHome(residentCtx);
    expect(home.balance).toBeDefined();

    // 1. Resident creates complaint via portal
    const complaint = await createResidentComplaint(residentCtx, {
      title: `Portal shower mixer leak ${Date.now()}`,
      description: "Cold water handle dripping continuously.",
      priority: TicketPriority.HIGH,
    });
    createdTicketIds.push(complaint.id);
    expect(complaint.status).toBe(TicketStatus.OPEN);

    // 2. Maintenance staff resolves complaint -> triggers resident notification
    const resolved = await updateTicketWorkflow(maintCtx, {
      ticketId: complaint.id,
      status: TicketStatus.RESOLVED,
      assigneeId: maintCtx.user.id,
      note: "Replaced ceramic cartridge and tested seal.",
    });
    expect(resolved.status).toBe(TicketStatus.RESOLVED);
    createdNotificationKeys.push(
      `ticket-status-${complaint.id}-${TicketStatus.RESOLVED}`,
    );

    // 3. Resident verifies event timeline and reopens ticket
    const residentList = await listResidentComplaints(residentCtx);
    const mine = residentList.find((t) => t.id === complaint.id);
    expect(mine?.events.length).toBeGreaterThanOrEqual(2);

    const reopened = await reopenResidentComplaint(residentCtx, {
      ticketId: complaint.id,
      note: "Slight drip returned after 10 minutes.",
    });
    expect(reopened.status).toBe(TicketStatus.REOPENED);

    // 4. Owner publishes announcement & broadcasts in-app notification
    const { announcement, notifiedCount } = await createPropertyAnnouncement(
      ownerCtx,
      {
        propertyId: residentCtx.property.id,
        title: `Gate curfew update ${Date.now()}`,
        body: "Main biometric gate serviced at 5 PM.",
        notifyResidents: true,
      },
    );
    createdAnnouncementIds.push(announcement.id);
    createdNotificationKeys.push(
      `announcement-${announcement.id}-${residentCtx.user.id}`,
    );
    expect(notifiedCount).toBeGreaterThanOrEqual(1);

    // 5. Rent due reminders are idempotent across repeated triggers
    await generateDueRentNotifications(ownerCtx, {
      propertyId: residentCtx.property.id,
    });
    const secondRun = await generateDueRentNotifications(ownerCtx, {
      propertyId: residentCtx.property.id,
    });
    expect(secondRun.createdCount).toBe(0);

    // 6. Resident marks announcement alert as read
    const inbox = await listResidentNoticesAndAlerts(residentCtx);
    const alert = inbox.notifications.find((n) =>
      n.title.includes(announcement.title),
    );
    expect(alert).toBeDefined();
    if (alert) {
      const readAlert = await markResidentNotificationRead(residentCtx, {
        notificationId: alert.id,
      });
      expect(readAlert.readAt).not.toBeNull();
    }

    // 7. Resident cannot access another resident's invoice
    const foreignInvoice = await db.invoice.findFirst({
      where: {
        residentId: { not: residentCtx.resident.id },
      },
      select: { id: true },
    });
    if (foreignInvoice) {
      await expect(
        getResidentInvoiceForPortal(residentCtx, foreignInvoice.id),
      ).rejects.toThrow(NotFoundError);
    }
  });
});
