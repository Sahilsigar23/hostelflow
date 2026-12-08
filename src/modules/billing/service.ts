import {
  AllocationStatus,
  InvoiceLineKind,
  InvoiceStatus,
  LateFeeType,
  LedgerEntryType,
  Prisma,
} from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import {
  computeProratedRent,
  formatMoneyString,
  getMonthCycleBounds,
  minMoney,
  toDecimal,
} from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  addInvoiceLineSchema,
  applyLateFeesSchema,
  generateBillingCycleSchema,
  type AddInvoiceLineInput,
  type ApplyLateFeesInput,
  type GenerateBillingCycleInput,
} from "@/lib/validations/finance";
import { ConflictError } from "@/modules/auth/service";

export function computeInvoiceDueDate(
  periodStart: Date,
  billingDay: number,
): Date {
  const year = periodStart.getUTCFullYear();
  const month = periodStart.getUTCMonth();
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const clampedDay = Math.min(
    Math.max(1, Math.trunc(billingDay)),
    lastDayOfMonth,
  );
  return new Date(Date.UTC(year, month, clampedDay));
}

export function computeLateFeeAmount(params: {
  lateFeeType: LateFeeType;
  lateFeeValue: Decimal.Value;
  lateFeeCap?: Decimal.Value | null;
  nonFeeBilledTotal: Decimal.Value;
  paidAmount: Decimal.Value;
  currentBalanceDue: Decimal.Value;
}): Decimal {
  if (params.lateFeeType === LateFeeType.NONE) {
    return new Decimal(0);
  }
  const rateOrFixed = toDecimal(params.lateFeeValue);
  if (rateOrFixed.lte(0)) {
    return new Decimal(0);
  }
  const balanceDue = toDecimal(params.currentBalanceDue);
  const nonFeePrincipalRemaining = toDecimal(params.nonFeeBilledTotal).minus(
    toDecimal(params.paidAmount),
  );
  if (balanceDue.lte(0) || nonFeePrincipalRemaining.lte(0)) {
    return new Decimal(0);
  }

  let rawFee: Decimal;
  if (params.lateFeeType === LateFeeType.FIXED) {
    rawFee = rateOrFixed;
  } else {
    rawFee = nonFeePrincipalRemaining.mul(rateOrFixed).div(100);
  }

  const cap = toDecimal(params.lateFeeCap ?? 0);
  const boundedFee = cap.gt(0) ? minMoney(rawFee, cap) : rawFee;
  const rounded = boundedFee.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return rounded.gt(0) ? rounded : new Decimal(0);
}

export async function listScopedInvoices(
  ctx: StaffContext,
  options?: { propertyId?: string },
) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Billing read permission required");
  }

  if (
    options?.propertyId &&
    !ctx.allowedPropertyIds.includes(options.propertyId)
  ) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const targetPropertyIds = options?.propertyId
    ? [options.propertyId]
    : ctx.allowedPropertyIds;

  const [invoices, properties] = await Promise.all([
    db.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: targetPropertyIds },
      },
      include: {
        property: { select: { id: true, name: true } },
        resident: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        lines: true,
        allocations: {
          where: { payment: { status: "CONFIRMED" } },
          select: { amount: true },
        },
      },
      orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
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
  ]);

  return {
    properties,
    invoices: invoices.map((inv) => {
      const paidAmount = inv.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.amount)),
        new Decimal(0),
      );
      const total = toDecimal(inv.total);
      const balanceDue = total.minus(paidAmount);

      return {
        id: inv.id,
        number: inv.number,
        propertyId: inv.propertyId,
        propertyName: inv.property.name,
        residentId: inv.residentId,
        residentName: `${inv.resident.firstName} ${inv.resident.lastName}`,
        residentEmail: inv.resident.email,
        periodStart: inv.periodStart.toISOString().slice(0, 10),
        periodEnd: inv.periodEnd.toISOString().slice(0, 10),
        dueDate: inv.dueDate ? inv.dueDate.toISOString().slice(0, 10) : null,
        status: inv.status,
        subtotal: inv.subtotal.toString(),
        total: inv.total.toString(),
        paidAmount: formatMoneyString(paidAmount),
        balanceDue: formatMoneyString(balanceDue.lt(0) ? 0 : balanceDue),
        issuedAt: inv.issuedAt ? inv.issuedAt.toISOString() : null,
        lines: inv.lines.map((l) => ({
          id: l.id,
          kind: l.kind,
          description: l.description,
          amount: l.amount.toString(),
        })),
      };
    }),
  };
}

export async function getScopedInvoiceDetail(
  ctx: StaffContext,
  invoiceId: string,
) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Billing read permission required");
  }

  const invoice = await db.invoice.findFirst({
    where: {
      id: invoiceId,
      organizationId: ctx.organization.id,
    },
    include: {
      organization: true,
      property: true,
      resident: true,
      lines: true,
      allocations: {
        where: { payment: { status: "CONFIRMED" } },
        include: { payment: true },
      },
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }
  if (!ctx.allowedPropertyIds.includes(invoice.propertyId)) {
    throw new ForbiddenError(
      "Invoice is outside your authorized property scope",
    );
  }

  const paidAmount = invoice.allocations.reduce(
    (sum, a) => sum.plus(toDecimal(a.amount)),
    new Decimal(0),
  );
  const balanceDue = toDecimal(invoice.total).minus(paidAmount);

  return {
    id: invoice.id,
    number: invoice.number,
    organizationName: invoice.organization.name,
    propertyName: invoice.property.name,
    propertyAddress: `${invoice.property.addressLine}, ${invoice.property.city}, ${invoice.property.state} ${invoice.property.postalCode}`,
    residentName: `${invoice.resident.firstName} ${invoice.resident.lastName}`,
    residentEmail: invoice.resident.email,
    residentPhone: invoice.resident.phone,
    periodStart: invoice.periodStart.toISOString().slice(0, 10),
    periodEnd: invoice.periodEnd.toISOString().slice(0, 10),
    dueDate: invoice.dueDate
      ? invoice.dueDate.toISOString().slice(0, 10)
      : null,
    status: invoice.status,
    subtotal: invoice.subtotal.toString(),
    total: invoice.total.toString(),
    paidAmount: formatMoneyString(paidAmount),
    balanceDue: formatMoneyString(balanceDue.lt(0) ? 0 : balanceDue),
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    lines: invoice.lines.map((l) => ({
      id: l.id,
      kind: l.kind,
      description: l.description,
      amount: l.amount.toString(),
    })),
    payments: invoice.allocations.map((a) => ({
      id: a.payment.id,
      amountAllocated: a.amount.toString(),
      method: a.payment.method,
      receivedAt: a.payment.receivedAt
        ? a.payment.receivedAt.toISOString()
        : null,
    })),
  };
}

export function parseInvoiceSequenceNumber(invoiceNumber: string): number {
  const match = /^INV-\d{4}-\d{2}-(\d+)(?:-|$)/.exec(invoiceNumber.trim());
  if (!match) return 0;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

async function reserveInvoiceSequenceRange(
  tx: Prisma.TransactionClient,
  organizationId: string,
  periodKey: string,
  count: number,
): Promise<number> {
  if (count <= 0) {
    return 0;
  }

  const existingInvoices = await tx.invoice.findMany({
    where: {
      organizationId,
      number: { startsWith: `INV-${periodKey}-` },
    },
    select: { number: true },
  });

  let maxExisting = 0;
  for (const inv of existingInvoices) {
    const seq = parseInvoiceSequenceNumber(inv.number);
    if (seq > maxExisting) {
      maxExisting = seq;
    }
  }

  const id = `invseq_${crypto.randomUUID()}`;
  const rows = await tx.$queryRaw<Array<{ lastSeq: number }>>`
    INSERT INTO "InvoiceSequence" ("id", "organizationId", "periodKey", "lastSeq", "updatedAt")
    VALUES (${id}, ${organizationId}, ${periodKey}, ${maxExisting + count}, NOW())
    ON CONFLICT ("organizationId", "periodKey") DO UPDATE
    SET
      "lastSeq" = GREATEST("InvoiceSequence"."lastSeq", ${maxExisting}) + ${count},
      "updatedAt" = NOW()
    RETURNING "lastSeq"
  `;

  const lastSeq = rows[0]?.lastSeq ?? maxExisting + count;
  return lastSeq - count + 1;
}

function isResidentCycleDuplicateError(
  err: Prisma.PrismaClientKnownRequestError,
): boolean {
  if (err.code !== "P2002") return false;
  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("residentId") && target.includes("periodStart");
  }
  if (typeof target === "string") {
    return target.includes("residentId") && target.includes("periodStart");
  }
  return false;
}

/**
 * Generates recurring monthly rent invoices for all allocations overlapping [periodStart, periodEnd].
 * Idempotent per (residentId, periodStart): re-running creates zero duplicates.
 */
export async function generateMonthlyInvoices(
  ctx: StaffContext,
  input: GenerateBillingCycleInput,
): Promise<{ createdCount: number; skippedCount: number }> {
  if (!hasStaffCapability(ctx.role, "billing:write")) {
    throw new ForbiddenError("Billing write permission required");
  }

  const parsed = generateBillingCycleSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const { periodStart, periodEnd } = getMonthCycleBounds(
    parsed.year,
    parsed.month,
  );
  const monthLabel = `${parsed.year}-${String(parsed.month).padStart(2, "0")}`;

  return db.$transaction(async (tx) => {
    const property = await tx.property.findFirst({
      where: {
        id: parsed.propertyId,
        organizationId: ctx.organization.id,
        archivedAt: null,
      },
      select: { id: true, name: true, billingDay: true },
    });
    if (!property) {
      throw new NotFoundError("Active property not found");
    }
    const cycleDueDate = computeInvoiceDueDate(
      periodStart,
      property.billingDay,
    );

    const allocations = await tx.bedAllocation.findMany({
      where: {
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.ENDED] },
        startDate: { lte: periodEnd },
        OR: [{ endDate: null }, { endDate: { gte: periodStart } }],
        bed: { propertyId: property.id },
        resident: { organizationId: ctx.organization.id },
      },
      include: {
        bed: { select: { code: true } },
        resident: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { startDate: "asc" },
    });

    const byResident = new Map<string, typeof allocations>();
    for (const alloc of allocations) {
      const list = byResident.get(alloc.residentId) ?? [];
      list.push(alloc);
      byResident.set(alloc.residentId, list);
    }

    const existingInvoices = await tx.invoice.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: { in: Array.from(byResident.keys()) },
        periodStart,
      },
      select: { residentId: true },
    });
    const existingSet = new Set(existingInvoices.map((i) => i.residentId));

    const pendingToBill: Array<{
      residentId: string;
      lineInputs: Array<{
        kind: InvoiceLineKind;
        description: string;
        amount: string;
      }>;
      totalStr: string;
    }> = [];

    let skippedCount = 0;

    for (const [residentId, resAllocs] of byResident.entries()) {
      if (existingSet.has(residentId)) {
        skippedCount += 1;
        continue;
      }

      const lineInputs: Array<{
        kind: InvoiceLineKind;
        description: string;
        amount: string;
      }> = [];
      let totalDecimal = new Decimal(0);

      for (const alloc of resAllocs) {
        const prorated = computeProratedRent({
          monthlyRent: alloc.monthlyRent.toString(),
          cycleStart: periodStart,
          cycleEnd: periodEnd,
          activeStart: alloc.startDate,
          activeEnd: alloc.endDate,
        });

        if (prorated.amount.lte(0)) {
          continue;
        }

        totalDecimal = totalDecimal.plus(prorated.amount);
        const daySuffix =
          prorated.activeDays < prorated.totalDays
            ? ` (prorated ${prorated.activeDays}/${prorated.totalDays} days)`
            : "";

        lineInputs.push({
          kind: InvoiceLineKind.RENT,
          description: `${monthLabel} Bed Rent (${alloc.bed.code})${daySuffix}`,
          amount: formatMoneyString(prorated.amount),
        });
      }

      if (lineInputs.length === 0 || totalDecimal.lte(0)) {
        skippedCount += 1;
        continue;
      }

      pendingToBill.push({
        residentId,
        lineInputs,
        totalStr: formatMoneyString(totalDecimal),
      });
    }

    let nextSeq = await reserveInvoiceSequenceRange(
      tx,
      ctx.organization.id,
      monthLabel,
      pendingToBill.length,
    );

    let createdCount = 0;

    for (const item of pendingToBill) {
      const seqNum = nextSeq;
      nextSeq += 1;
      const number = `INV-${monthLabel}-${String(seqNum).padStart(4, "0")}-${property.id.slice(-3).toUpperCase()}`;

      try {
        const invoice = await tx.invoice.create({
          data: {
            organizationId: ctx.organization.id,
            propertyId: property.id,
            residentId: item.residentId,
            number,
            periodStart,
            periodEnd,
            dueDate: cycleDueDate,
            status: InvoiceStatus.ISSUED,
            subtotal: item.totalStr,
            total: item.totalStr,
            issuedAt: new Date(),
            lines: {
              create: item.lineInputs,
            },
          },
        });

        await tx.ledgerEntry.create({
          data: {
            organizationId: ctx.organization.id,
            residentId: item.residentId,
            type: LedgerEntryType.CHARGE,
            amount: item.totalStr,
            memo: `Invoice ${invoice.number} (${monthLabel})`,
            invoiceId: invoice.id,
          },
        });

        createdCount += 1;
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          isResidentCycleDuplicateError(err)
        ) {
          skippedCount += 1;
          continue;
        }
        throw err;
      }
    }

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BILLING_CYCLE_GENERATED",
      entityType: "Property",
      entityId: property.id,
      summary: `Generated ${createdCount} invoice(s) for ${property.name} (${monthLabel}); skipped ${skippedCount} existing.`,
    });

    return { createdCount, skippedCount };
  });
}

/**
 * Appends an adjustment/discount/fee line to an issued invoice without mutating prior lines,
 * recomputes invoice total & status, and posts a corresponding append-only LedgerEntry.
 */
export async function addInvoiceLineAdjustment(
  ctx: StaffContext,
  input: AddInvoiceLineInput,
) {
  if (!hasStaffCapability(ctx.role, "billing:write")) {
    throw new ForbiddenError("Billing write permission required");
  }

  const parsed = addInvoiceLineSchema.parse(input);

  return db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: {
        id: parsed.invoiceId,
        organizationId: ctx.organization.id,
      },
      include: {
        lines: true,
        allocations: {
          where: { payment: { status: "CONFIRMED" } },
          select: { amount: true },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundError("Invoice not found");
    }
    if (!ctx.allowedPropertyIds.includes(invoice.propertyId)) {
      throw new ForbiddenError("Invoice is outside your authorized scope");
    }
    if (invoice.status === InvoiceStatus.VOID) {
      throw new ConflictError("Cannot adjust a voided invoice.");
    }

    const rawAmt = toDecimal(parsed.amount);
    const signedAmt =
      parsed.kind === InvoiceLineKind.DISCOUNT ||
      (parsed.kind === InvoiceLineKind.ADJUSTMENT &&
        parsed.direction === "CREDIT")
        ? rawAmt.negated()
        : rawAmt;

    const currentTotal = toDecimal(invoice.total);
    const nextTotal = currentTotal.plus(signedAmt);
    if (nextTotal.lt(0)) {
      throw new ConflictError("Adjustment would make invoice total negative.");
    }

    const paidTotal = invoice.allocations.reduce(
      (sum, a) => sum.plus(toDecimal(a.amount)),
      new Decimal(0),
    );

    const nextStatus =
      paidTotal.gte(nextTotal) && nextTotal.gt(0)
        ? InvoiceStatus.PAID
        : paidTotal.gt(0)
          ? InvoiceStatus.PARTIALLY_PAID
          : InvoiceStatus.ISSUED;

    await tx.invoiceLine.create({
      data: {
        invoiceId: invoice.id,
        kind: parsed.kind,
        description: parsed.description,
        amount: formatMoneyString(signedAmt),
      },
    });

    const nextTotalStr = formatMoneyString(nextTotal);
    const updated = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        subtotal: nextTotalStr,
        total: nextTotalStr,
        status: nextStatus,
      },
    });

    await tx.ledgerEntry.create({
      data: {
        organizationId: ctx.organization.id,
        residentId: invoice.residentId,
        type: LedgerEntryType.ADJUSTMENT,
        amount: formatMoneyString(signedAmt),
        memo: `${parsed.kind}: ${parsed.description} (${invoice.number})`,
        invoiceId: invoice.id,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "INVOICE_ADJUSTED",
      entityType: "Invoice",
      entityId: invoice.id,
      summary: `Adjusted ${invoice.number} by ₹${formatMoneyString(signedAmt)} (${parsed.description}).`,
    });

    return updated;
  });
}

function isInvoiceDedupeConflict(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code !== "P2002") return false;
  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("invoiceId") && target.includes("dedupeKey");
  }
  if (typeof target === "string") {
    return target.includes("invoiceId") && target.includes("dedupeKey");
  }
  return false;
}

/**
 * Applies configured property late fees once per overdue invoice whose persisted
 * dueDate + lateFeeGraceDays has elapsed, without compounding previously added fees.
 */
export async function applyLateFeesForProperty(
  ctx: StaffContext,
  input: ApplyLateFeesInput,
): Promise<{
  appliedCount: number;
  skippedCount: number;
  totalFeeApplied: string;
}> {
  if (!hasStaffCapability(ctx.role, "billing:write")) {
    throw new ForbiddenError("Billing write permission required");
  }

  const parsed = applyLateFeesSchema.parse(input);
  if (!ctx.allowedPropertyIds.includes(parsed.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const now = new Date();
  const asOfDay = parsed.asOfDate
    ? new Date(`${parsed.asOfDate}T00:00:00.000Z`)
    : new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );

  const property = await db.property.findFirst({
    where: {
      id: parsed.propertyId,
      organizationId: ctx.organization.id,
      archivedAt: null,
    },
    select: {
      id: true,
      name: true,
      billingDay: true,
      lateFeeType: true,
      lateFeeGraceDays: true,
      lateFeeValue: true,
      lateFeeCap: true,
    },
  });
  if (!property) {
    throw new NotFoundError("Active property not found");
  }

  if (
    property.lateFeeType === LateFeeType.NONE ||
    toDecimal(property.lateFeeValue).lte(0)
  ) {
    throw new ConflictError(
      "Configure a late fee mode (FIXED or PERCENTAGE) and positive value on this property before applying late fees.",
    );
  }

  const candidates = await db.invoice.findMany({
    where: {
      organizationId: ctx.organization.id,
      propertyId: property.id,
      status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
    },
    select: { id: true, dueDate: true, periodStart: true },
  });

  let appliedCount = 0;
  let skippedCount = 0;
  let totalAppliedDecimal = new Decimal(0);

  for (const candidate of candidates) {
    const effectiveDueDate =
      candidate.dueDate ??
      computeInvoiceDueDate(candidate.periodStart, property.billingDay);
    const dueUtcMidnight = new Date(
      Date.UTC(
        effectiveDueDate.getUTCFullYear(),
        effectiveDueDate.getUTCMonth(),
        effectiveDueDate.getUTCDate(),
      ),
    );
    const graceCutoff = new Date(
      dueUtcMidnight.getTime() + property.lateFeeGraceDays * 86_400_000,
    );

    if (asOfDay.getTime() <= graceCutoff.getTime()) {
      skippedCount += 1;
      continue;
    }

    try {
      const outcome = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${candidate.id} FOR UPDATE`;

        const invoice = await tx.invoice.findFirst({
          where: {
            id: candidate.id,
            organizationId: ctx.organization.id,
          },
          include: {
            lines: true,
            allocations: {
              where: { payment: { status: "CONFIRMED" } },
              select: { amount: true },
            },
          },
        });

        if (
          !invoice ||
          (invoice.status !== InvoiceStatus.ISSUED &&
            invoice.status !== InvoiceStatus.PARTIALLY_PAID)
        ) {
          return { applied: false as const, fee: new Decimal(0) };
        }

        const alreadyCharged = invoice.lines.some(
          (l) => l.dedupeKey === "LATE_FEE",
        );
        if (alreadyCharged) {
          return { applied: false as const, fee: new Decimal(0) };
        }

        const paidAmount = invoice.allocations.reduce(
          (sum, a) => sum.plus(toDecimal(a.amount)),
          new Decimal(0),
        );
        const currentTotal = toDecimal(invoice.total);
        const currentBalanceDue = currentTotal.minus(paidAmount);
        const nonFeeBilledTotal = invoice.lines
          .filter((l) => l.kind !== InvoiceLineKind.FEE)
          .reduce((sum, l) => sum.plus(toDecimal(l.amount)), new Decimal(0));

        const fee = computeLateFeeAmount({
          lateFeeType: property.lateFeeType,
          lateFeeValue: property.lateFeeValue,
          lateFeeCap: property.lateFeeCap ?? 0,
          nonFeeBilledTotal,
          paidAmount,
          currentBalanceDue,
        });

        if (fee.lte(0)) {
          return { applied: false as const, fee: new Decimal(0) };
        }

        const feeStr = formatMoneyString(fee);
        const nextTotal = currentTotal.plus(fee);
        const nextTotalStr = formatMoneyString(nextTotal);
        const nextStatus = paidAmount.gt(0)
          ? InvoiceStatus.PARTIALLY_PAID
          : InvoiceStatus.ISSUED;

        await tx.invoiceLine.create({
          data: {
            invoiceId: invoice.id,
            kind: InvoiceLineKind.FEE,
            dedupeKey: "LATE_FEE",
            description: `Late fee (overdue past ${dueUtcMidnight.toISOString().slice(0, 10)} + ${property.lateFeeGraceDays}d grace)`,
            amount: feeStr,
          },
        });

        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            ...(invoice.dueDate ? {} : { dueDate: dueUtcMidnight }),
            subtotal: nextTotalStr,
            total: nextTotalStr,
            status: nextStatus,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            organizationId: ctx.organization.id,
            residentId: invoice.residentId,
            type: LedgerEntryType.CHARGE,
            amount: feeStr,
            memo: `Late fee on ${invoice.number} (${property.name})`,
            invoiceId: invoice.id,
          },
        });

        await writeAuditLog(tx, {
          organizationId: ctx.organization.id,
          actorId: ctx.user.id,
          action: "LATE_FEE_APPLIED",
          entityType: "Invoice",
          entityId: invoice.id,
          summary: `Applied INR ${feeStr} late fee to ${invoice.number}.`,
        });

        return { applied: true as const, fee };
      });

      if (outcome.applied) {
        appliedCount += 1;
        totalAppliedDecimal = totalAppliedDecimal.plus(outcome.fee);
      } else {
        skippedCount += 1;
      }
    } catch (err) {
      if (isInvoiceDedupeConflict(err)) {
        skippedCount += 1;
        continue;
      }
      throw err;
    }
  }

  return {
    appliedCount,
    skippedCount,
    totalFeeApplied: formatMoneyString(totalAppliedDecimal),
  };
}
