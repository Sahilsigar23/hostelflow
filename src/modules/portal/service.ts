import {
  AllocationStatus,
  DocumentVerification,
  PaymentStatus,
  TicketStatus,
} from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { validateResidentDocumentBuffer } from "@/lib/files/validation";
import { formatMoneyString, toDecimal } from "@/lib/money";
import {
  NotFoundError,
  writeAuditLog,
  type ResidentContext,
} from "@/lib/permissions/guards";
import {
  createResidentTicketSchema,
  markNotificationReadSchema,
  reopenResidentTicketSchema,
  type CreateResidentTicketInput,
  type ReopenResidentTicketInput,
} from "@/lib/validations/operations";
import { addResidentDocumentSchema } from "@/lib/validations/residents";
import { ConflictError } from "@/modules/auth/service";
import { computeResidentBalancesFromLedger } from "@/modules/ledger/service";

export async function getResidentPortalHome(ctx: ResidentContext) {
  const [
    allocation,
    latestInvoices,
    openTicketsCount,
    unreadAlertsCount,
    announcements,
    ledgerEntries,
    confirmedPayments,
    allocatedPayments,
  ] = await Promise.all([
    db.bedAllocation.findFirst({
      where: {
        residentId: ctx.resident.id,
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
      },
      include: {
        bed: {
          include: {
            room: {
              include: {
                floor: { include: { building: true } },
                roomType: true,
              },
            },
          },
        },
      },
    }),
    db.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
      orderBy: { periodStart: "desc" },
      take: 3,
    }),
    db.ticket.count({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
        status: {
          in: [
            TicketStatus.OPEN,
            TicketStatus.ASSIGNED,
            TicketStatus.IN_PROGRESS,
            TicketStatus.REOPENED,
          ],
        },
      },
    }),
    db.notification.count({
      where: {
        userId: ctx.user.id,
        readAt: null,
      },
    }),
    db.announcement.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: ctx.property.id,
      },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    db.ledgerEntry.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
      select: { type: true, amount: true },
    }),
    db.payment.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
        status: PaymentStatus.CONFIRMED,
      },
      select: { amount: true },
    }),
    db.paymentAllocation.findMany({
      where: {
        payment: {
          organizationId: ctx.organization.id,
          residentId: ctx.resident.id,
          status: PaymentStatus.CONFIRMED,
        },
      },
      select: { amount: true },
    }),
  ]);

  const balance = computeResidentBalancesFromLedger({
    entries: ledgerEntries.map((e) => ({
      type: e.type,
      amount: e.amount.toString(),
    })),
    confirmedPaymentsTotal: confirmedPayments.reduce(
      (s, p) => s.plus(toDecimal(p.amount)),
      new Decimal(0),
    ),
    allocatedPaymentsTotal: allocatedPayments.reduce(
      (s, a) => s.plus(toDecimal(a.amount)),
      new Decimal(0),
    ),
  });

  return {
    allocation,
    latestInvoices,
    openTicketsCount,
    unreadAlertsCount,
    announcements,
    balance,
  };
}

export async function getResidentPaymentsAndLedger(ctx: ResidentContext) {
  const [invoices, payments, ledgerEntries, deposit] = await Promise.all([
    db.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
      include: {
        allocations: {
          where: { payment: { status: PaymentStatus.CONFIRMED } },
          select: { amount: true },
        },
      },
      orderBy: { periodStart: "desc" },
    }),
    db.payment.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
      include: {
        allocations: {
          include: { invoice: { select: { number: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.ledgerEntry.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
      include: {
        invoice: { select: { number: true } },
        payment: { select: { method: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.securityDeposit.findUnique({
      where: { residentId: ctx.resident.id },
    }),
  ]);

  const confirmedPaymentsTotal = payments
    .filter((p) => p.status === PaymentStatus.CONFIRMED)
    .reduce((s, p) => s.plus(toDecimal(p.amount)), new Decimal(0));

  const allocatedPaymentsTotal = payments
    .filter((p) => p.status === PaymentStatus.CONFIRMED)
    .flatMap((p) => p.allocations)
    .reduce((s, a) => s.plus(toDecimal(a.amount)), new Decimal(0));

  const summary = computeResidentBalancesFromLedger({
    entries: ledgerEntries.map((e) => ({
      type: e.type,
      amount: e.amount.toString(),
    })),
    confirmedPaymentsTotal,
    allocatedPaymentsTotal,
  });

  return {
    summary,
    depositAmount: deposit ? deposit.amount.toString() : "0.00",
    invoices: invoices.map((inv) => {
      const paid = inv.allocations.reduce(
        (s, a) => s.plus(toDecimal(a.amount)),
        new Decimal(0),
      );
      const due = toDecimal(inv.total).minus(paid);
      return {
        id: inv.id,
        number: inv.number,
        periodStart: inv.periodStart.toISOString().slice(0, 10),
        periodEnd: inv.periodEnd.toISOString().slice(0, 10),
        dueDate: inv.dueDate ? inv.dueDate.toISOString().slice(0, 10) : null,
        status: inv.status,
        total: inv.total.toString(),
        paidAmount: formatMoneyString(paid),
        balanceDue: formatMoneyString(due.lt(0) ? 0 : due),
      };
    }),
    payments: payments.map((p) => ({
      id: p.id,
      amount: p.amount.toString(),
      status: p.status,
      method: p.method,
      receivedAt: (p.receivedAt ?? p.createdAt).toISOString().slice(0, 10),
      invoiceNumbers: p.allocations.map((a) => a.invoice.number),
    })),
    ledgerEntries: ledgerEntries.map((e) => ({
      id: e.id,
      type: e.type,
      amount: e.amount.toString(),
      memo: e.memo,
      reference: e.invoice?.number ?? e.payment?.method ?? "—",
      createdAt: e.createdAt.toISOString().slice(0, 10),
    })),
  };
}

export async function getResidentInvoiceForPortal(
  ctx: ResidentContext,
  invoiceId: string,
) {
  const invoice = await db.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: ctx.organization.id,
      residentId: ctx.resident.id,
    },
    include: {
      lines: true,
      allocations: {
        where: { payment: { status: PaymentStatus.CONFIRMED } },
        include: { payment: true },
      },
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const paid = invoice.allocations.reduce(
    (s, a) => s.plus(toDecimal(a.amount)),
    new Decimal(0),
  );
  const due = toDecimal(invoice.total).minus(paid);

  return {
    id: invoice.id,
    number: invoice.number,
    organizationName: ctx.organization.name,
    propertyName: ctx.property.name,
    residentName: `${ctx.resident.firstName} ${ctx.resident.lastName}`,
    residentEmail: ctx.resident.email,
    periodStart: invoice.periodStart.toISOString().slice(0, 10),
    periodEnd: invoice.periodEnd.toISOString().slice(0, 10),
    dueDate: invoice.dueDate
      ? invoice.dueDate.toISOString().slice(0, 10)
      : null,
    status: invoice.status,
    subtotal: invoice.subtotal.toString(),
    total: invoice.total.toString(),
    paidAmount: formatMoneyString(paid),
    balanceDue: formatMoneyString(due.lt(0) ? 0 : due),
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    propertyAddress: `${ctx.property.addressLine}, ${ctx.property.city}, ${ctx.property.state} ${ctx.property.postalCode}`,
    residentPhone: ctx.resident.phone,
    payments: invoice.allocations.map((a) => ({
      id: a.payment.id,
      amountAllocated: a.amount.toString(),
      method: a.payment.method,
      receivedAt: a.payment.receivedAt
        ? a.payment.receivedAt.toISOString()
        : null,
    })),
    lines: invoice.lines.map((l) => ({
      id: l.id,
      kind: l.kind,
      description: l.description,
      amount: l.amount.toString(),
    })),
  };
}

export async function getResidentPaymentReceiptForPortal(
  ctx: ResidentContext,
  paymentId: string,
) {
  const payment = await db.payment.findFirst({
    where: {
      id: paymentId,
      organizationId: ctx.organization.id,
      residentId: ctx.resident.id,
    },
    include: {
      allocations: { include: { invoice: true } },
    },
  });

  if (!payment) {
    throw new NotFoundError("Payment receipt not found");
  }

  return {
    id: payment.id,
    organizationName: ctx.organization.name,
    propertyName: ctx.property.name,
    residentName: `${ctx.resident.firstName} ${ctx.resident.lastName}`,
    amount: payment.amount.toString(),
    status: payment.status,
    method: payment.method,
    idempotencyKey: payment.idempotencyKey,
    date: (payment.receivedAt ?? payment.createdAt).toISOString().slice(0, 10),
    note: payment.note,
    allocations: payment.allocations.map((a) => ({
      invoiceNumber: a.invoice.number,
      amount: a.amount.toString(),
    })),
  };
}

export async function listResidentComplaints(ctx: ResidentContext) {
  const tickets = await db.ticket.findMany({
    where: {
      organizationId: ctx.organization.id,
      residentId: ctx.resident.id,
    },
    include: {
      room: { select: { number: true } },
      bed: { select: { code: true } },
      assignee: { select: { name: true, email: true } },
      events: {
        include: { actor: { select: { name: true, email: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return tickets.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    roomNumber: t.room?.number ?? null,
    bedCode: t.bed?.code ?? null,
    assigneeName: t.assignee?.name ?? t.assignee?.email ?? "Unassigned",
    createdAt: t.createdAt.toISOString(),
    events: t.events.map((ev) => ({
      id: ev.id,
      status: ev.status,
      note: ev.note,
      actorName: ev.actor?.name ?? ev.actor?.email ?? "Resident / Staff",
      createdAt: ev.createdAt.toISOString(),
    })),
  }));
}

export async function createResidentComplaint(
  ctx: ResidentContext,
  input: CreateResidentTicketInput,
) {
  const parsed = createResidentTicketSchema.parse(input);

  return db.$transaction(async (tx) => {
    const alloc = await tx.bedAllocation.findFirst({
      where: {
        residentId: ctx.resident.id,
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
      },
      include: { bed: { select: { id: true, roomId: true } } },
    });

    const ticket = await tx.ticket.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: ctx.property.id,
        residentId: ctx.resident.id,
        bedId: alloc?.bed.id ?? null,
        roomId: alloc?.bed.roomId ?? null,
        title: parsed.title,
        description: parsed.description,
        priority: parsed.priority,
        status: TicketStatus.OPEN,
        events: {
          create: {
            actorId: ctx.user.id,
            status: TicketStatus.OPEN,
            note: "Submitted via Resident Portal.",
          },
        },
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_TICKET_CREATED",
      entityType: "Ticket",
      entityId: ticket.id,
      summary: `Resident ${ctx.resident.firstName} ${ctx.resident.lastName} raised ticket "${ticket.title}".`,
    });

    return ticket;
  });
}

export async function reopenResidentComplaint(
  ctx: ResidentContext,
  input: ReopenResidentTicketInput,
) {
  const parsed = reopenResidentTicketSchema.parse(input);

  return db.$transaction(async (tx) => {
    const ticket = await tx.ticket.findFirst({
      where: {
        id: parsed.ticketId,
        organizationId: ctx.organization.id,
        residentId: ctx.resident.id,
      },
    });
    if (!ticket) {
      throw new NotFoundError("Ticket not found");
    }

    if (
      ticket.status !== TicketStatus.RESOLVED &&
      ticket.status !== TicketStatus.CLOSED
    ) {
      throw new ConflictError(
        "Only resolved or closed tickets can be reopened",
      );
    }

    const updated = await tx.ticket.update({
      where: { id: ticket.id },
      data: {
        status: TicketStatus.REOPENED,
        events: {
          create: {
            actorId: ctx.user.id,
            status: TicketStatus.REOPENED,
            note: parsed.note,
          },
        },
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_TICKET_REOPENED",
      entityType: "Ticket",
      entityId: updated.id,
      summary: `Resident reopened ticket "${updated.title}": ${parsed.note}`,
    });

    return updated;
  });
}

export async function listResidentNoticesAndAlerts(ctx: ResidentContext) {
  const [announcements, notifications] = await Promise.all([
    db.announcement.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: ctx.property.id,
      },
      include: {
        author: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.notification.findMany({
      where: {
        userId: ctx.user.id,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    announcements: announcements.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      authorName: a.author?.name ?? a.author?.email ?? "Management",
      createdAt: a.createdAt.toISOString(),
    })),
    notifications: notifications.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function markResidentNotificationRead(
  ctx: ResidentContext,
  input: { notificationId: string },
) {
  const parsed = markNotificationReadSchema.parse(input);
  const existing = await db.notification.findFirst({
    where: {
      id: parsed.notificationId,
      userId: ctx.user.id,
    },
  });
  if (!existing) {
    throw new NotFoundError("Notification not found");
  }

  return db.notification.update({
    where: { id: existing.id },
    data: { readAt: existing.readAt ?? new Date() },
  });
}

export async function getResidentDocumentsView(ctx: ResidentContext) {
  const [documents, emergencyContact, allocations] = await Promise.all([
    db.residentDocument.findMany({
      where: { residentId: ctx.resident.id },
      orderBy: { createdAt: "desc" },
    }),
    db.emergencyContact.findUnique({
      where: { residentId: ctx.resident.id },
    }),
    db.bedAllocation.findMany({
      where: { residentId: ctx.resident.id },
      include: {
        bed: {
          include: {
            room: {
              include: { floor: { include: { building: true } } },
            },
          },
        },
      },
      orderBy: { startDate: "desc" },
    }),
  ]);

  return {
    residentName: `${ctx.resident.firstName} ${ctx.resident.lastName}`,
    agreementStatus: ctx.resident.agreementStatus,
    emergencyContact,
    documents: documents.map((d) => ({
      id: d.id,
      type: d.documentType,
      lastFour: d.lastFour,
      fileName: d.fileName,
      mimeType: d.mimeType,
      byteSize: d.byteSize,
      hasFile: Boolean(d.fileName),
      verification: d.status,
      createdAt: d.createdAt.toISOString().slice(0, 10),
    })),
    allocations: allocations.map((a) => ({
      id: a.id,
      status: a.status,
      bedCode: a.bed.code,
      roomNumber: a.bed.room.number,
      buildingName: a.bed.room.floor.building.name,
      monthlyRent: a.monthlyRent.toString(),
      startDate: a.startDate.toISOString().slice(0, 10),
      endDate: a.endDate ? a.endDate.toISOString().slice(0, 10) : null,
    })),
  };
}

export async function uploadPrivateResidentDocumentForPortal(
  ctx: ResidentContext,
  input: {
    documentType: string;
    lastFour: string;
    fileName: string;
    claimedMimeType?: string | null;
    bytes: Uint8Array;
  },
) {
  const parsedMeta = addResidentDocumentSchema.parse({
    residentId: ctx.resident.id,
    documentType: input.documentType,
    lastFour: input.lastFour,
  });

  const validatedFile = validateResidentDocumentBuffer({
    bytes: input.bytes,
    originalName: input.fileName,
    claimedMimeType: input.claimedMimeType,
  });

  return db.$transaction(async (tx) => {
    const doc = await tx.residentDocument.create({
      data: {
        residentId: ctx.resident.id,
        documentType: parsedMeta.documentType,
        lastFour: parsedMeta.lastFour,
        fileName: validatedFile.fileName,
        mimeType: validatedFile.mimeType,
        byteSize: validatedFile.byteSize,
        sha256: validatedFile.sha256,
        uploadedByUserId: ctx.user.id,
        status: DocumentVerification.PENDING,
        blob: {
          create: {
            data: Buffer.from(input.bytes),
          },
        },
      },
      select: {
        id: true,
        documentType: true,
        lastFour: true,
        fileName: true,
        mimeType: true,
        byteSize: true,
        status: true,
        createdAt: true,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "RESIDENT_PORTAL_DOCUMENT_UPLOADED",
      entityType: "ResidentDocument",
      entityId: doc.id,
      summary: `Resident uploaded private ${doc.documentType} (*${doc.lastFour}, ${doc.byteSize} bytes).`,
    });

    return doc;
  });
}

export async function getPrivateResidentDocumentForPortal(
  ctx: ResidentContext,
  documentId: string,
) {
  const doc = await db.residentDocument.findUnique({
    where: { id: documentId },
    include: {
      resident: { select: { id: true, organizationId: true } },
      blob: { select: { data: true } },
    },
  });

  if (
    !doc ||
    doc.resident.organizationId !== ctx.organization.id ||
    doc.residentId !== ctx.resident.id
  ) {
    throw new NotFoundError("Document not found");
  }
  if (!doc.blob || !doc.mimeType || !doc.fileName) {
    throw new NotFoundError(
      "No uploaded binary file is attached to this document",
    );
  }

  return {
    id: doc.id,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    bytes: doc.blob.data,
  };
}
