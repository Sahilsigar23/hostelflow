import {
  InvoiceStatus,
  LedgerEntryType,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { formatMoneyString, minMoney, toDecimal } from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  recordDepositSchema,
  recordPaymentSchema,
  updatePaymentStatusSchema,
  type RecordDepositInput,
  type RecordPaymentInput,
  type UpdatePaymentStatusInput,
} from "@/lib/validations/finance";
import { ConflictError } from "@/modules/auth/service";

async function allocatePaymentInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    residentId: string;
    paymentId: string;
    amount: Decimal;
    preferredInvoiceId?: string;
  },
) {
  let remaining = params.amount;

  const openInvoices = await tx.invoice.findMany({
    where: {
      organizationId: params.organizationId,
      residentId: params.residentId,
      status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
    },
    include: {
      allocations: {
        where: { payment: { status: PaymentStatus.CONFIRMED } },
        select: { amount: true },
      },
    },
    orderBy: { periodStart: "asc" },
  });

  if (params.preferredInvoiceId) {
    openInvoices.sort((a, b) => {
      if (a.id === params.preferredInvoiceId) return -1;
      if (b.id === params.preferredInvoiceId) return 1;
      return a.periodStart.getTime() - b.periodStart.getTime();
    });
  }

  for (const inv of openInvoices) {
    if (remaining.lte(0)) break;

    const alreadyPaid = inv.allocations.reduce(
      (sum, a) => sum.plus(toDecimal(a.amount)),
      new Decimal(0),
    );
    const invTotal = toDecimal(inv.total);
    const due = invTotal.minus(alreadyPaid);
    if (due.lte(0)) continue;

    const allocateAmt = minMoney(remaining, due);
    if (allocateAmt.lte(0)) continue;

    await tx.paymentAllocation.create({
      data: {
        paymentId: params.paymentId,
        invoiceId: inv.id,
        amount: formatMoneyString(allocateAmt),
      },
    });

    const newPaid = alreadyPaid.plus(allocateAmt);
    const nextStatus = newPaid.gte(invTotal)
      ? InvoiceStatus.PAID
      : InvoiceStatus.PARTIALLY_PAID;

    await tx.invoice.update({
      where: { id: inv.id },
      data: { status: nextStatus },
    });

    remaining = remaining.minus(allocateAmt);
  }
}

export async function listScopedPayments(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Payment read permission required");
  }

  const [payments, residents, openInvoices] = await Promise.all([
    db.payment.findMany({
      where: {
        organizationId: ctx.organization.id,
        resident: {
          propertyId: { in: ctx.allowedPropertyIds },
        },
      },
      include: {
        resident: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            property: { select: { name: true } },
          },
        },
        allocations: {
          include: {
            invoice: { select: { number: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.resident.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        property: { select: { name: true } },
      },
      orderBy: { firstName: "asc" },
    }),
    db.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
      },
      select: {
        id: true,
        number: true,
        residentId: true,
        total: true,
        allocations: {
          where: { payment: { status: PaymentStatus.CONFIRMED } },
          select: { amount: true },
        },
      },
      orderBy: { periodStart: "asc" },
    }),
  ]);

  return {
    residents: residents.map((r) => ({
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      email: r.email,
      propertyName: r.property.name,
    })),
    openInvoices: openInvoices.map((inv) => {
      const paid = inv.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.amount)),
        new Decimal(0),
      );
      const due = toDecimal(inv.total).minus(paid);
      return {
        id: inv.id,
        number: inv.number,
        residentId: inv.residentId,
        balanceDue: formatMoneyString(due.lt(0) ? 0 : due),
      };
    }),
    payments: payments.map((p) => {
      const allocated = p.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.amount)),
        new Decimal(0),
      );
      const unallocated = toDecimal(p.amount).minus(allocated);
      return {
        id: p.id,
        residentId: p.residentId,
        residentName: `${p.resident.firstName} ${p.resident.lastName}`,
        propertyName: p.resident.property.name,
        amount: p.amount.toString(),
        allocatedAmount: formatMoneyString(allocated),
        unallocatedAmount:
          p.status === PaymentStatus.CONFIRMED
            ? formatMoneyString(unallocated.lt(0) ? 0 : unallocated)
            : "0.00",
        status: p.status,
        method: p.method,
        idempotencyKey: p.idempotencyKey,
        receivedAt: p.receivedAt ? p.receivedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
        note: p.note,
        invoiceNumbers: p.allocations.map((a) => a.invoice.number),
      };
    }),
  };
}

export async function getScopedPaymentReceipt(
  ctx: StaffContext,
  paymentId: string,
) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Payment read permission required");
  }

  const payment = await db.payment.findFirst({
    where: {
      id: paymentId,
      organizationId: ctx.organization.id,
    },
    include: {
      organization: true,
      resident: {
        include: { property: true },
      },
      allocations: {
        include: { invoice: true },
      },
    },
  });

  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  if (!ctx.allowedPropertyIds.includes(payment.resident.propertyId)) {
    throw new ForbiddenError("Payment is outside your authorized scope");
  }

  return {
    id: payment.id,
    organizationName: payment.organization.name,
    propertyName: payment.resident.property.name,
    residentName: `${payment.resident.firstName} ${payment.resident.lastName}`,
    residentEmail: payment.resident.email,
    amount: payment.amount.toString(),
    status: payment.status,
    method: payment.method,
    idempotencyKey: payment.idempotencyKey,
    receivedAt: payment.receivedAt ? payment.receivedAt.toISOString() : null,
    createdAt: payment.createdAt.toISOString(),
    note: payment.note,
    allocations: payment.allocations.map((a) => ({
      invoiceNumber: a.invoice.number,
      amount: a.amount.toString(),
    })),
  };
}

/**
 * Idempotent payment recording. Duplicate callbacks with the same (organizationId, idempotencyKey)
 * return the existing record without double-posting to invoices or the resident ledger.
 */
export async function recordPayment(
  ctx: StaffContext,
  input: RecordPaymentInput,
) {
  if (!hasStaffCapability(ctx.role, "payments:write")) {
    throw new ForbiddenError("Payment write permission required");
  }

  const parsed = recordPaymentSchema.parse(input);

  const existing = await db.payment.findUnique({
    where: {
      organizationId_idempotencyKey: {
        organizationId: ctx.organization.id,
        idempotencyKey: parsed.idempotencyKey,
      },
    },
  });
  if (existing) {
    return { payment: existing, idempotentReplay: true };
  }

  try {
    const payment = await db.$transaction(async (tx) => {
      const resident = await tx.resident.findFirst({
        where: {
          id: parsed.residentId,
          organizationId: ctx.organization.id,
        },
        select: {
          id: true,
          propertyId: true,
          firstName: true,
          lastName: true,
        },
      });
      if (!resident) {
        throw new NotFoundError("Resident not found");
      }
      if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
        throw new ForbiddenError("Resident is outside your authorized scope");
      }

      if (parsed.invoiceId) {
        const inv = await tx.invoice.findFirst({
          where: {
            id: parsed.invoiceId,
            organizationId: ctx.organization.id,
            residentId: resident.id,
          },
          select: { id: true },
        });
        if (!inv) {
          throw new NotFoundError(
            "Target invoice does not belong to this resident",
          );
        }
      }

      const amountDecimal = toDecimal(parsed.amount);
      const amountStr = formatMoneyString(amountDecimal);
      const isConfirmed = parsed.status === PaymentStatus.CONFIRMED;

      const created = await tx.payment.create({
        data: {
          organizationId: ctx.organization.id,
          residentId: resident.id,
          amount: amountStr,
          status: parsed.status,
          method: parsed.method,
          idempotencyKey: parsed.idempotencyKey,
          receivedAt: isConfirmed ? new Date() : null,
          note: parsed.note || null,
        },
      });

      if (isConfirmed) {
        await allocatePaymentInTx(tx, {
          organizationId: ctx.organization.id,
          residentId: resident.id,
          paymentId: created.id,
          amount: amountDecimal,
          preferredInvoiceId: parsed.invoiceId,
        });

        await tx.ledgerEntry.create({
          data: {
            organizationId: ctx.organization.id,
            residentId: resident.id,
            type: LedgerEntryType.PAYMENT,
            amount: formatMoneyString(amountDecimal.negated()),
            memo: `${parsed.method} payment confirmed (${parsed.idempotencyKey})`,
            paymentId: created.id,
            invoiceId: parsed.invoiceId || null,
          },
        });
      }

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "PAYMENT_RECORDED",
        entityType: "Payment",
        entityId: created.id,
        summary: `Recorded ${parsed.status} ${parsed.method} payment of ₹${amountStr} for ${resident.firstName} ${resident.lastName}.`,
      });

      return created;
    });

    return { payment, idempotentReplay: false };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const replay = await db.payment.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: ctx.organization.id,
            idempotencyKey: parsed.idempotencyKey,
          },
        },
      });
      if (replay) {
        return { payment: replay, idempotentReplay: true };
      }
    }
    throw err;
  }
}

export async function updatePaymentStatus(
  ctx: StaffContext,
  input: UpdatePaymentStatusInput,
) {
  if (!hasStaffCapability(ctx.role, "payments:write")) {
    throw new ForbiddenError("Payment write permission required");
  }

  const parsed = updatePaymentStatusSchema.parse(input);

  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: {
        id: parsed.paymentId,
        organizationId: ctx.organization.id,
      },
      include: {
        resident: {
          select: {
            id: true,
            propertyId: true,
            firstName: true,
            lastName: true,
          },
        },
        allocations: true,
      },
    });

    if (!payment) {
      throw new NotFoundError("Payment not found");
    }
    if (!ctx.allowedPropertyIds.includes(payment.resident.propertyId)) {
      throw new ForbiddenError("Payment is outside your authorized scope");
    }

    if (payment.status === parsed.status) {
      return payment;
    }

    if (
      payment.status === PaymentStatus.PENDING &&
      parsed.status === PaymentStatus.CONFIRMED
    ) {
      const amountDecimal = toDecimal(payment.amount);
      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CONFIRMED,
          receivedAt: new Date(),
        },
      });

      await allocatePaymentInTx(tx, {
        organizationId: ctx.organization.id,
        residentId: payment.residentId,
        paymentId: payment.id,
        amount: amountDecimal,
        preferredInvoiceId: parsed.invoiceId,
      });

      await tx.ledgerEntry.create({
        data: {
          organizationId: ctx.organization.id,
          residentId: payment.residentId,
          type: LedgerEntryType.PAYMENT,
          amount: formatMoneyString(amountDecimal.negated()),
          memo: `${payment.method} payment confirmed (${payment.idempotencyKey})`,
          paymentId: payment.id,
        },
      });

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "PAYMENT_CONFIRMED",
        entityType: "Payment",
        entityId: payment.id,
        summary: `Confirmed pending payment of ₹${payment.amount.toString()} for ${payment.resident.firstName} ${payment.resident.lastName}.`,
      });

      return updated;
    }

    if (
      payment.status === PaymentStatus.PENDING &&
      parsed.status === PaymentStatus.FAILED
    ) {
      return tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });
    }

    if (
      payment.status === PaymentStatus.CONFIRMED &&
      parsed.status === PaymentStatus.REVERSED
    ) {
      const affectedInvoiceIds = payment.allocations.map((a) => a.invoiceId);

      await tx.paymentAllocation.deleteMany({
        where: { paymentId: payment.id },
      });

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.REVERSED },
      });

      for (const invId of affectedInvoiceIds) {
        const inv = await tx.invoice.findUnique({
          where: { id: invId },
          include: {
            allocations: {
              where: { payment: { status: PaymentStatus.CONFIRMED } },
              select: { amount: true },
            },
          },
        });
        if (!inv) continue;
        const paid = inv.allocations.reduce(
          (sum, a) => sum.plus(toDecimal(a.amount)),
          new Decimal(0),
        );
        const total = toDecimal(inv.total);
        const nextStatus = paid.gte(total)
          ? InvoiceStatus.PAID
          : paid.gt(0)
            ? InvoiceStatus.PARTIALLY_PAID
            : InvoiceStatus.ISSUED;
        await tx.invoice.update({
          where: { id: inv.id },
          data: { status: nextStatus },
        });
      }

      await tx.ledgerEntry.create({
        data: {
          organizationId: ctx.organization.id,
          residentId: payment.residentId,
          type: LedgerEntryType.ADJUSTMENT,
          amount: payment.amount.toString(),
          memo: `Payment reversed (${payment.idempotencyKey})`,
          paymentId: payment.id,
        },
      });

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "PAYMENT_REVERSED",
        entityType: "Payment",
        entityId: payment.id,
        summary: `Reversed payment of ₹${payment.amount.toString()} for ${payment.resident.firstName} ${payment.resident.lastName}.`,
      });

      return updated;
    }

    throw new ConflictError(
      `Invalid payment status transition from ${payment.status} to ${parsed.status}.`,
    );
  });
}

/**
 * Records a security deposit receipt (kept strictly separate from rent revenue).
 */
export async function recordSecurityDeposit(
  ctx: StaffContext,
  input: RecordDepositInput,
) {
  if (!hasStaffCapability(ctx.role, "payments:write")) {
    throw new ForbiddenError("Payment write permission required");
  }

  const parsed = recordDepositSchema.parse(input);

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsed.residentId,
        organizationId: ctx.organization.id,
      },
      include: { deposit: true },
    });

    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }

    const addAmt = toDecimal(parsed.amount);
    const nextTotal = resident.deposit
      ? toDecimal(resident.deposit.amount).plus(addAmt)
      : addAmt;
    const receivedAt = new Date(`${parsed.receivedOn}T00:00:00.000Z`);

    const deposit = await tx.securityDeposit.upsert({
      where: { residentId: resident.id },
      create: {
        residentId: resident.id,
        amount: formatMoneyString(nextTotal),
        receivedAt,
      },
      update: {
        amount: formatMoneyString(nextTotal),
      },
    });

    await tx.ledgerEntry.create({
      data: {
        organizationId: ctx.organization.id,
        residentId: resident.id,
        type: LedgerEntryType.DEPOSIT_RECEIVED,
        amount: formatMoneyString(addAmt),
        memo: `Security deposit liability received on ${parsed.receivedOn}`,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "SECURITY_DEPOSIT_RECORDED",
      entityType: "SecurityDeposit",
      entityId: deposit.id,
      summary: `Recorded ₹${formatMoneyString(addAmt)} security deposit for ${resident.firstName} ${resident.lastName}.`,
    });

    return deposit;
  });
}
