import {
  MembershipStatus,
  Prisma,
  StaffRole,
  TicketPriority,
  TicketStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  createTicketSchema,
  updateTicketSchema,
  type CreateTicketInput,
  type UpdateTicketInput,
} from "@/lib/validations/operations";

async function notifyUserSafely(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    title: string;
    body: string;
    dedupeKey: string;
  },
) {
  await tx.notification.createMany({
    data: [params],
    skipDuplicates: true,
  });
}

export async function listScopedTickets(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "maintenance:read")) {
    throw new ForbiddenError("Maintenance read permission required");
  }

  const [tickets, properties, rooms, staffMembers] = await Promise.all([
    db.ticket.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
      },
      include: {
        property: { select: { id: true, name: true } },
        room: { select: { id: true, number: true } },
        bed: { select: { id: true, code: true } },
        resident: {
          select: { id: true, firstName: true, lastName: true },
        },
        assignee: { select: { id: true, name: true, email: true } },
        events: {
          include: {
            actor: { select: { name: true, email: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ createdAt: "desc" }],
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
    db.room.findMany({
      where: {
        propertyId: { in: ctx.allowedPropertyIds },
        archivedAt: null,
      },
      select: {
        id: true,
        propertyId: true,
        number: true,
      },
      orderBy: { number: "asc" },
    }),
    db.membership.findMany({
      where: {
        organizationId: ctx.organization.id,
        status: MembershipStatus.ACTIVE,
        role: {
          in: [StaffRole.OWNER, StaffRole.ADMINISTRATOR, StaffRole.MAINTENANCE],
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  return {
    properties,
    rooms,
    staffMembers: staffMembers.map((m) => ({
      id: m.user.id,
      name: m.user.name ?? m.user.email ?? "Staff",
      role: m.role,
    })),
    tickets: tickets.map((t) => ({
      id: t.id,
      propertyId: t.propertyId,
      propertyName: t.property.name,
      roomNumber: t.room?.number ?? null,
      bedCode: t.bed?.code ?? null,
      residentId: t.residentId,
      residentName: t.resident
        ? `${t.resident.firstName} ${t.resident.lastName}`
        : null,
      assigneeId: t.assigneeId,
      assigneeName: t.assignee?.name ?? t.assignee?.email ?? "Unassigned",
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      events: t.events.map((ev) => ({
        id: ev.id,
        status: ev.status,
        note: ev.note,
        actorName: ev.actor?.name ?? ev.actor?.email ?? "System",
        createdAt: ev.createdAt.toISOString(),
      })),
    })),
  };
}

export async function createStaffTicket(
  ctx: StaffContext,
  input: CreateTicketInput,
) {
  if (!hasStaffCapability(ctx.role, "maintenance:write")) {
    throw new ForbiddenError("Maintenance write permission required");
  }

  const parsed = createTicketSchema.parse(input);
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

    if (parsed.roomId) {
      const room = await tx.room.findFirst({
        where: {
          id: parsed.roomId,
          propertyId: property.id,
          archivedAt: null,
        },
        select: { id: true },
      });
      if (!room) {
        throw new NotFoundError("Room not found in selected property");
      }
    }

    if (parsed.bedId) {
      const bed = await tx.bed.findFirst({
        where: {
          id: parsed.bedId,
          propertyId: property.id,
          archivedAt: null,
        },
        select: { id: true },
      });
      if (!bed) {
        throw new NotFoundError("Bed not found in selected property");
      }
    }

    if (parsed.residentId) {
      const resident = await tx.resident.findFirst({
        where: {
          id: parsed.residentId,
          organizationId: ctx.organization.id,
          propertyId: property.id,
        },
        select: { id: true },
      });
      if (!resident) {
        throw new NotFoundError("Resident not found in selected property");
      }
    }

    if (parsed.assigneeId) {
      const assigneeMembership = await tx.membership.findFirst({
        where: {
          organizationId: ctx.organization.id,
          userId: parsed.assigneeId,
          status: MembershipStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (!assigneeMembership) {
        throw new NotFoundError("Assignee is not an active staff member");
      }
    }

    const initialStatus = parsed.assigneeId
      ? TicketStatus.ASSIGNED
      : TicketStatus.OPEN;

    const ticket = await tx.ticket.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        roomId: parsed.roomId || null,
        bedId: parsed.bedId || null,
        residentId: parsed.residentId || null,
        assigneeId: parsed.assigneeId || null,
        title: parsed.title,
        description: parsed.description,
        priority: parsed.priority,
        status: initialStatus,
        events: {
          create: {
            actorId: ctx.user.id,
            status: initialStatus,
            note: parsed.assigneeId
              ? "Ticket created and assigned."
              : "Ticket logged by staff.",
          },
        },
      },
    });

    if (parsed.assigneeId) {
      await notifyUserSafely(tx, {
        userId: parsed.assigneeId,
        title: `Assigned: ${ticket.title}`,
        body: `Priority ${ticket.priority} ticket in ${property.name}.`,
        dedupeKey: `ticket-assigned-${ticket.id}-${parsed.assigneeId}`,
      });
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "TICKET_CREATED",
      entityType: "Ticket",
      entityId: ticket.id,
      summary: `Logged ${ticket.priority} maintenance ticket "${ticket.title}" in ${property.name}.`,
    });

    return ticket;
  });
}

export async function updateTicketWorkflow(
  ctx: StaffContext,
  input: UpdateTicketInput,
) {
  if (!hasStaffCapability(ctx.role, "maintenance:write")) {
    throw new ForbiddenError("Maintenance write permission required");
  }

  const parsed = updateTicketSchema.parse(input);

  return db.$transaction(async (tx) => {
    const existing = await tx.ticket.findFirst({
      where: {
        id: parsed.ticketId,
        organizationId: ctx.organization.id,
      },
      include: {
        property: { select: { name: true } },
        resident: { select: { userId: true } },
      },
    });

    if (!existing) {
      throw new NotFoundError("Ticket not found");
    }
    if (!ctx.allowedPropertyIds.includes(existing.propertyId)) {
      throw new ForbiddenError("Ticket is outside your authorized scope");
    }

    let nextAssigneeId = existing.assigneeId;
    if (parsed.assigneeId !== undefined) {
      if (parsed.assigneeId === null || parsed.assigneeId === "") {
        nextAssigneeId = null;
      } else {
        const member = await tx.membership.findFirst({
          where: {
            organizationId: ctx.organization.id,
            userId: parsed.assigneeId,
            status: MembershipStatus.ACTIVE,
          },
          select: { id: true },
        });
        if (!member) {
          throw new NotFoundError("Assignee is not an active staff member");
        }
        nextAssigneeId = parsed.assigneeId;
      }
    }

    const updated = await tx.ticket.update({
      where: { id: existing.id },
      data: {
        status: parsed.status,
        priority: (parsed.priority ?? existing.priority) as TicketPriority,
        assigneeId: nextAssigneeId,
        events: {
          create: {
            actorId: ctx.user.id,
            status: parsed.status,
            note: parsed.note,
          },
        },
      },
    });

    if (nextAssigneeId && nextAssigneeId !== existing.assigneeId) {
      await notifyUserSafely(tx, {
        userId: nextAssigneeId,
        title: `Assigned: ${updated.title}`,
        body: `Assigned in ${existing.property.name}: ${parsed.note}`,
        dedupeKey: `ticket-assigned-${updated.id}-${nextAssigneeId}-${updated.status}`,
      });
    }

    if (
      existing.resident?.userId &&
      existing.status !== parsed.status &&
      (parsed.status === TicketStatus.IN_PROGRESS ||
        parsed.status === TicketStatus.RESOLVED ||
        parsed.status === TicketStatus.CLOSED)
    ) {
      await notifyUserSafely(tx, {
        userId: existing.resident.userId,
        title: `Ticket ${parsed.status}: ${updated.title}`,
        body: parsed.note,
        dedupeKey: `ticket-status-${updated.id}-${parsed.status}`,
      });
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "TICKET_UPDATED",
      entityType: "Ticket",
      entityId: updated.id,
      summary: `Updated ticket "${updated.title}" to ${updated.status}: ${parsed.note}`,
    });

    return updated;
  });
}
