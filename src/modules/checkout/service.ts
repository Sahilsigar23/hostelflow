import {
  AllocationStatus,
  BedStatus,
  CheckoutStatus,
  InvoiceStatus,
  LedgerEntryType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ResidentStatus,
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
  addDeductionSchema,
  initiateCheckoutSchema,
  settleCheckoutSchema,
  type AddDeductionInput,
  type InitiateCheckoutInput,
  type SettleCheckoutInput,
} from "@/lib/validations/finance";
import { ConflictError } from "@/modules/auth/service";

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

interface OpenInvoiceDue {
  id: string;
  number: string;
  total: Decimal;
  alreadyPaid: Decimal;
  due: Decimal;
}

/**
 * Authoritative outstanding-dues calculation for a resident.
 * Combines unpaid balances on ISSUED/PARTIALLY_PAID invoices with any non-invoiced
 * ledger charges/adjustments (invoiceId = null), subtracting unallocated confirmed payments.
 * Never double-counts invoice-backed ledger CHARGE rows against invoice totals.
 */
async function computeAuthoritativeResidentDues(
  tx: Prisma.TransactionClient | typeof db,
  organizationId: string,
  residentId: string,
): Promise<{
  openInvoices: OpenInvoiceDue[];
  openInvoicesTotal: Decimal;
  uninvoicedNetDebt: Decimal;
  totalOutstandingDues: Decimal;
}> {
  const [invoices, nonInvoiceLedger, confirmedPayments, allocatedPayments] =
    await Promise.all([
      tx.invoice.findMany({
        where: {
          organizationId,
          residentId,
          status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
        },
        include: {
          allocations: {
            where: { payment: { status: PaymentStatus.CONFIRMED } },
            select: { amount: true },
          },
        },
        orderBy: { periodStart: "asc" },
      }),
      tx.ledgerEntry.findMany({
        where: {
          organizationId,
          residentId,
          invoiceId: null,
          type: { in: [LedgerEntryType.CHARGE, LedgerEntryType.ADJUSTMENT] },
        },
        select: { amount: true },
      }),
      tx.payment.findMany({
        where: {
          organizationId,
          residentId,
          status: PaymentStatus.CONFIRMED,
        },
        select: { amount: true },
      }),
      tx.paymentAllocation.findMany({
        where: {
          payment: {
            organizationId,
            residentId,
            status: PaymentStatus.CONFIRMED,
          },
        },
        select: { amount: true },
      }),
    ]);

  const openInvoices: OpenInvoiceDue[] = [];
  let openInvoicesTotal = new Decimal(0);

  for (const inv of invoices) {
    const invTotal = toDecimal(inv.total);
    const alreadyPaid = inv.allocations.reduce(
      (sum, a) => sum.plus(toDecimal(a.amount)),
      new Decimal(0),
    );
    const due = invTotal.minus(alreadyPaid);
    if (due.gt(0)) {
      openInvoices.push({
        id: inv.id,
        number: inv.number,
        total: invTotal,
        alreadyPaid,
        due,
      });
      openInvoicesTotal = openInvoicesTotal.plus(due);
    }
  }

  const confirmedTotal = confirmedPayments.reduce(
    (sum, p) => sum.plus(toDecimal(p.amount)),
    new Decimal(0),
  );
  const allocatedTotal = allocatedPayments.reduce(
    (sum, a) => sum.plus(toDecimal(a.amount)),
    new Decimal(0),
  );
  const unallocatedCredit = confirmedTotal.minus(allocatedTotal);
  const effectiveUnallocatedCredit = unallocatedCredit.gt(0)
    ? unallocatedCredit
    : new Decimal(0);

  const nonInvoiceSum = nonInvoiceLedger.reduce(
    (sum, e) => sum.plus(toDecimal(e.amount)),
    new Decimal(0),
  );
  const rawUninvoicedDebt = nonInvoiceSum.minus(effectiveUnallocatedCredit);
  const uninvoicedNetDebt = rawUninvoicedDebt.gt(0)
    ? rawUninvoicedDebt
    : new Decimal(0);

  return {
    openInvoices,
    openInvoicesTotal,
    uninvoicedNetDebt,
    totalOutstandingDues: openInvoicesTotal.plus(uninvoicedNetDebt),
  };
}

export function calculateNetRefundableDeposit(params: {
  depositTotal: Decimal.Value;
  deductionsTotal: Decimal.Value;
  priorRefundsTotal: Decimal.Value;
  unpaidDuesTotal: Decimal.Value;
}): Decimal {
  const net = toDecimal(params.depositTotal)
    .minus(toDecimal(params.deductionsTotal))
    .minus(toDecimal(params.priorRefundsTotal))
    .minus(toDecimal(params.unpaidDuesTotal));
  return net.gt(0) ? net : new Decimal(0);
}

export async function listScopedCheckouts(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Checkout read permission required");
  }

  const [checkouts, activeResidents] = await Promise.all([
    db.checkout.findMany({
      where: {
        resident: {
          organizationId: ctx.organization.id,
          propertyId: { in: ctx.allowedPropertyIds },
        },
      },
      include: {
        resident: {
          include: {
            property: { select: { name: true, noticePeriodDays: true } },
            deposit: true,
          },
        },
        requestedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        deductions: {
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
          },
        },
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.resident.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
        status: { in: [ResidentStatus.ACTIVE, ResidentStatus.NOTICE] },
      },
      include: {
        property: { select: { name: true, noticePeriodDays: true } },
        deposit: true,
      },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const canApproveRole = hasStaffCapability(ctx.role, "checkout:approve");

  const mappedCheckouts = await Promise.all(
    checkouts.map(async (c) => {
      const depositTotal = c.resident.deposit
        ? toDecimal(c.resident.deposit.amount)
        : new Decimal(0);
      const deductionsTotal = c.deductions.reduce(
        (sum, d) => sum.plus(toDecimal(d.amount)),
        new Decimal(0),
      );
      const refundsTotal = c.refunds
        .filter((r) => r.status === RefundStatus.CONFIRMED)
        .reduce((sum, r) => sum.plus(toDecimal(r.amount)), new Decimal(0));

      const dues =
        c.status === CheckoutStatus.CLOSED ||
        c.status === CheckoutStatus.REFUNDED
          ? { totalOutstandingDues: new Decimal(0) }
          : await computeAuthoritativeResidentDues(
              db,
              ctx.organization.id,
              c.residentId,
            );

      const refundableBalance = calculateNetRefundableDeposit({
        depositTotal,
        deductionsTotal,
        priorRefundsTotal: refundsTotal,
        unpaidDuesTotal: dues.totalOutstandingDues,
      });

      const forbiddenApprovers = new Set<string>();
      if (c.requestedById) forbiddenApprovers.add(c.requestedById);
      for (const d of c.deductions) {
        if (d.createdById) forbiddenApprovers.add(d.createdById);
      }

      const isCreatorBlocked = forbiddenApprovers.has(ctx.user.id);

      return {
        id: c.id,
        residentId: c.residentId,
        residentName: `${c.resident.firstName} ${c.resident.lastName}`,
        residentStatus: c.resident.status,
        propertyName: c.resident.property.name,
        noticeDate: c.noticeDate.toISOString().slice(0, 10),
        departureDate: c.departureDate.toISOString().slice(0, 10),
        status: c.status,
        requestedByName: c.requestedBy?.name ?? c.requestedBy?.email ?? null,
        approvedByName: c.approvedBy?.name ?? c.approvedBy?.email ?? null,
        canCurrentUserApprove: canApproveRole && !isCreatorBlocked,
        isCreatorBlocked,
        depositTotal: formatMoneyString(depositTotal),
        deductionsTotal: formatMoneyString(deductionsTotal),
        unpaidDuesTotal: formatMoneyString(dues.totalOutstandingDues),
        unpaidDuesNetted: c.unpaidDuesNetted.toString(),
        refundsTotal: formatMoneyString(refundsTotal),
        refundableBalance: formatMoneyString(refundableBalance),
        deductions: c.deductions.map((d) => ({
          id: d.id,
          amount: d.amount.toString(),
          reason: d.reason,
          createdByName: d.createdBy?.name ?? d.createdBy?.email ?? null,
        })),
        refunds: c.refunds.map((r) => ({
          id: r.id,
          amount: r.amount.toString(),
          status: r.status,
          idempotencyKey: r.idempotencyKey,
        })),
      };
    }),
  );

  return {
    eligibleResidents: activeResidents.map((r) => ({
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      propertyName: r.property.name,
      noticePeriodDays: r.property.noticePeriodDays,
      depositAmount: r.deposit ? r.deposit.amount.toString() : "0.00",
      status: r.status,
    })),
    checkouts: mappedCheckouts,
  };
}

export async function initiateCheckoutNotice(
  ctx: StaffContext,
  input: InitiateCheckoutInput,
) {
  if (!hasStaffCapability(ctx.role, "checkout:request")) {
    throw new ForbiddenError("Checkout request permission required");
  }

  const parsed = initiateCheckoutSchema.parse(input);

  return db.$transaction(async (tx) => {
    const resident = await tx.resident.findFirst({
      where: {
        id: parsed.residentId,
        organizationId: ctx.organization.id,
      },
      include: {
        property: { select: { id: true, noticePeriodDays: true } },
      },
    });

    if (!resident) {
      throw new NotFoundError("Resident not found");
    }
    if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
      throw new ForbiddenError("Resident is outside your authorized scope");
    }
    if (resident.status === ResidentStatus.CHECKED_OUT) {
      throw new ConflictError("Resident is already checked out.");
    }

    const openCheckout = await tx.checkout.findFirst({
      where: {
        residentId: resident.id,
        status: { not: CheckoutStatus.CLOSED },
      },
      select: { id: true },
    });
    if (openCheckout) {
      throw new ConflictError(
        "An active checkout notice already exists for this resident.",
      );
    }

    const noticeDate = new Date(`${parsed.noticeDate}T00:00:00.000Z`);
    const departureDate = addUtcDays(
      noticeDate,
      resident.property.noticePeriodDays,
    );

    const checkout = await tx.checkout.create({
      data: {
        residentId: resident.id,
        noticeDate,
        departureDate,
        status: CheckoutStatus.NOTICE,
        requestedById: ctx.user.id,
      },
    });

    await tx.resident.update({
      where: { id: resident.id },
      data: { status: ResidentStatus.NOTICE },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "CHECKOUT_NOTICE_LOGGED",
      entityType: "Checkout",
      entityId: checkout.id,
      summary: `Logged checkout notice for ${resident.firstName} ${resident.lastName} (departure ${departureDate.toISOString().slice(0, 10)}).`,
    });

    return checkout;
  });
}

export async function addDepositDeduction(
  ctx: StaffContext,
  input: AddDeductionInput,
) {
  if (!hasStaffCapability(ctx.role, "checkout:request")) {
    throw new ForbiddenError("Checkout inspection permission required");
  }

  const parsed = addDeductionSchema.parse(input);

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Checkout" WHERE id = ${parsed.checkoutId} FOR UPDATE
    `;

    const checkout = await tx.checkout.findUnique({
      where: { id: parsed.checkoutId },
      include: {
        resident: {
          select: {
            id: true,
            organizationId: true,
            propertyId: true,
            firstName: true,
            lastName: true,
            deposit: true,
          },
        },
        deductions: true,
        refunds: { where: { status: RefundStatus.CONFIRMED } },
      },
    });

    if (!checkout || checkout.resident.organizationId !== ctx.organization.id) {
      throw new NotFoundError("Checkout record not found");
    }
    if (!ctx.allowedPropertyIds.includes(checkout.resident.propertyId)) {
      throw new ForbiddenError("Checkout is outside your authorized scope");
    }
    if (
      checkout.status !== CheckoutStatus.NOTICE &&
      checkout.status !== CheckoutStatus.INSPECTION
    ) {
      throw new ConflictError(
        `Deductions can only be added in NOTICE or INSPECTION state (current: ${checkout.status}).`,
      );
    }

    const depositTotal = checkout.resident.deposit
      ? toDecimal(checkout.resident.deposit.amount)
      : new Decimal(0);
    const currentDeductions = checkout.deductions.reduce(
      (sum, d) => sum.plus(toDecimal(d.amount)),
      new Decimal(0),
    );
    const currentRefunds = checkout.refunds.reduce(
      (sum, r) => sum.plus(toDecimal(r.amount)),
      new Decimal(0),
    );
    const dues = await computeAuthoritativeResidentDues(
      tx,
      ctx.organization.id,
      checkout.residentId,
    );
    const addAmt = toDecimal(parsed.amount);

    const remainingBeforeAdd = calculateNetRefundableDeposit({
      depositTotal,
      deductionsTotal: currentDeductions,
      priorRefundsTotal: currentRefunds,
      unpaidDuesTotal: dues.totalOutstandingDues,
    });

    if (addAmt.gt(remainingBeforeAdd)) {
      throw new ConflictError(
        `Deduction ₹${formatMoneyString(addAmt)} exceeds remaining deposit after unpaid dues (available: ₹${formatMoneyString(remainingBeforeAdd)}).`,
      );
    }

    const deduction = await tx.depositDeduction.create({
      data: {
        checkoutId: checkout.id,
        createdById: ctx.user.id,
        amount: formatMoneyString(addAmt),
        reason: parsed.reason,
      },
    });

    if (checkout.status === CheckoutStatus.NOTICE) {
      await tx.checkout.update({
        where: { id: checkout.id },
        data: { status: CheckoutStatus.INSPECTION },
      });
    }

    await tx.ledgerEntry.create({
      data: {
        organizationId: ctx.organization.id,
        residentId: checkout.residentId,
        type: LedgerEntryType.DEPOSIT_DEDUCTION,
        amount: formatMoneyString(addAmt.negated()),
        memo: `Deposit deduction: ${parsed.reason}`,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "DEPOSIT_DEDUCTION_ADDED",
      entityType: "DepositDeduction",
      entityId: deduction.id,
      summary: `Added ₹${formatMoneyString(addAmt)} deduction (${parsed.reason}) for ${checkout.resident.firstName} ${checkout.resident.lastName}.`,
    });

    return deduction;
  });
}

/**
 * Approves a checkout for settlement and refund.
 * Enforces maker-checker separation: the approver must differ from the requester
 * and from every staff member who recorded manual settlement deductions.
 */
export async function approveCheckoutSettlement(
  ctx: StaffContext,
  checkoutId: string,
) {
  if (!hasStaffCapability(ctx.role, "checkout:approve")) {
    throw new ForbiddenError("Checkout approval permission required");
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Checkout" WHERE id = ${checkoutId} FOR UPDATE
    `;

    const checkout = await tx.checkout.findUnique({
      where: { id: checkoutId },
      include: {
        resident: {
          select: {
            id: true,
            organizationId: true,
            propertyId: true,
            firstName: true,
            lastName: true,
          },
        },
        deductions: {
          select: { id: true, createdById: true },
        },
      },
    });

    if (!checkout || checkout.resident.organizationId !== ctx.organization.id) {
      throw new NotFoundError("Checkout record not found");
    }
    if (!ctx.allowedPropertyIds.includes(checkout.resident.propertyId)) {
      throw new ForbiddenError("Checkout is outside your authorized scope");
    }
    if (
      checkout.status !== CheckoutStatus.NOTICE &&
      checkout.status !== CheckoutStatus.INSPECTION
    ) {
      throw new ConflictError(
        `Only NOTICE or INSPECTION checkouts can be approved (current: ${checkout.status}).`,
      );
    }

    const forbiddenApprovers = new Set<string>();
    if (checkout.requestedById) {
      forbiddenApprovers.add(checkout.requestedById);
    }
    for (const d of checkout.deductions) {
      if (d.createdById) {
        forbiddenApprovers.add(d.createdById);
      }
    }

    if (forbiddenApprovers.has(ctx.user.id)) {
      throw new ForbiddenError(
        "Checkout approver must differ from the requester and every user who created settlement deductions.",
      );
    }

    const updated = await tx.checkout.update({
      where: { id: checkout.id },
      data: {
        status: CheckoutStatus.APPROVED,
        approvedById: ctx.user.id,
        approvedAt: new Date(),
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "CHECKOUT_APPROVED",
      entityType: "Checkout",
      entityId: checkout.id,
      summary: `Approved checkout settlement for ${checkout.resident.firstName} ${checkout.resident.lastName}.`,
    });

    return updated;
  });
}

/**
 * Settles an APPROVED checkout atomically:
 * 1. Enforces state & maker-checker separation.
 * 2. Computes authoritative unpaid dues and nets them against the security deposit
 *    via DepositDeduction, Payment/PaymentAllocation, Invoice status updates, and LedgerEntry.
 * 3. Issues an idempotent refund capped at remaining net refundable balance.
 * 4. Optionally releases BedAllocation/Bed and marks Resident CHECKED_OUT.
 */
export async function settleCheckoutAndRefund(
  ctx: StaffContext,
  input: SettleCheckoutInput,
) {
  if (!hasStaffCapability(ctx.role, "checkout:approve")) {
    throw new ForbiddenError("Checkout settlement permission required");
  }

  const parsed = settleCheckoutSchema.parse(input);

  const existingRefund = await db.refund.findUnique({
    where: { idempotencyKey: parsed.idempotencyKey },
    include: {
      checkout: {
        include: {
          resident: { select: { organizationId: true, propertyId: true } },
        },
      },
    },
  });
  if (existingRefund) {
    if (
      existingRefund.checkout.resident.organizationId !== ctx.organization.id ||
      !ctx.allowedPropertyIds.includes(
        existingRefund.checkout.resident.propertyId,
      )
    ) {
      throw new ForbiddenError("Checkout is outside your authorized scope");
    }
    return { refund: existingRefund, idempotentReplay: true };
  }

  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "Checkout" WHERE id = ${parsed.checkoutId} FOR UPDATE
      `;

      const checkout = await tx.checkout.findUnique({
        where: { id: parsed.checkoutId },
        include: {
          resident: {
            include: { deposit: true },
          },
          deductions: true,
          refunds: { where: { status: RefundStatus.CONFIRMED } },
        },
      });

      if (
        !checkout ||
        checkout.resident.organizationId !== ctx.organization.id
      ) {
        throw new NotFoundError("Checkout record not found");
      }
      if (!ctx.allowedPropertyIds.includes(checkout.resident.propertyId)) {
        throw new ForbiddenError("Checkout is outside your authorized scope");
      }

      const requestedRefund = toDecimal(parsed.refundAmount);

      if (
        checkout.status !== CheckoutStatus.APPROVED &&
        !(
          checkout.status === CheckoutStatus.REFUNDED &&
          requestedRefund.eq(0) &&
          parsed.confirmPhysicalExit
        )
      ) {
        throw new ConflictError(
          `Checkout must be APPROVED before settlement and refund (current status: ${checkout.status}).`,
        );
      }

      const forbiddenApprovers = new Set<string>();
      if (checkout.requestedById)
        forbiddenApprovers.add(checkout.requestedById);
      for (const d of checkout.deductions) {
        if (d.createdById) forbiddenApprovers.add(d.createdById);
      }

      if (forbiddenApprovers.has(ctx.user.id)) {
        throw new ForbiddenError(
          "Settlement cannot be executed by the checkout requester or deduction creator.",
        );
      }
      if (
        checkout.approvedById &&
        forbiddenApprovers.has(checkout.approvedById)
      ) {
        throw new ForbiddenError(
          "Checkout approval violates maker-checker separation.",
        );
      }

      const depositTotal = checkout.resident.deposit
        ? toDecimal(checkout.resident.deposit.amount)
        : new Decimal(0);
      const deductionsTotal = checkout.deductions.reduce(
        (sum, d) => sum.plus(toDecimal(d.amount)),
        new Decimal(0),
      );
      const priorRefundsTotal = checkout.refunds.reduce(
        (sum, r) => sum.plus(toDecimal(r.amount)),
        new Decimal(0),
      );

      let newlyNettedDues = new Decimal(0);

      if (checkout.status === CheckoutStatus.APPROVED) {
        const dues = await computeAuthoritativeResidentDues(
          tx,
          ctx.organization.id,
          checkout.residentId,
        );

        const availableDeposit = depositTotal
          .minus(deductionsTotal)
          .minus(priorRefundsTotal);
        const positiveAvailable = availableDeposit.gt(0)
          ? availableDeposit
          : new Decimal(0);

        newlyNettedDues = minMoney(
          dues.totalOutstandingDues,
          positiveAvailable,
        );

        if (newlyNettedDues.gt(0)) {
          const nettedStr = formatMoneyString(newlyNettedDues);

          await tx.depositDeduction.create({
            data: {
              checkoutId: checkout.id,
              createdById: null,
              amount: nettedStr,
              reason: "Unpaid resident dues netted at checkout",
            },
          });

          await tx.ledgerEntry.create({
            data: {
              organizationId: ctx.organization.id,
              residentId: checkout.residentId,
              type: LedgerEntryType.DEPOSIT_DEDUCTION,
              amount: formatMoneyString(newlyNettedDues.negated()),
              memo: `Security deposit netted against unpaid dues (checkout ${checkout.id})`,
            },
          });

          const invoiceOffset = minMoney(
            newlyNettedDues,
            dues.openInvoicesTotal,
          );
          if (invoiceOffset.gt(0)) {
            const invoiceOffsetStr = formatMoneyString(invoiceOffset);
            const netPayment = await tx.payment.create({
              data: {
                organizationId: ctx.organization.id,
                residentId: checkout.residentId,
                amount: invoiceOffsetStr,
                status: PaymentStatus.CONFIRMED,
                method: PaymentMethod.BANK,
                idempotencyKey: `checkout-net-${checkout.id}`,
                receivedAt: new Date(),
                note: `Netted from security deposit at checkout (${checkout.id})`,
              },
            });

            let remainingToAllocate = invoiceOffset;
            for (const inv of dues.openInvoices) {
              if (remainingToAllocate.lte(0)) break;
              const allocAmt = minMoney(remainingToAllocate, inv.due);
              if (allocAmt.lte(0)) continue;

              await tx.paymentAllocation.create({
                data: {
                  paymentId: netPayment.id,
                  invoiceId: inv.id,
                  amount: formatMoneyString(allocAmt),
                },
              });

              const nextPaid = inv.alreadyPaid.plus(allocAmt);
              const nextInvStatus = nextPaid.gte(inv.total)
                ? InvoiceStatus.PAID
                : InvoiceStatus.PARTIALLY_PAID;
              await tx.invoice.update({
                where: { id: inv.id },
                data: { status: nextInvStatus },
              });

              remainingToAllocate = remainingToAllocate.minus(allocAmt);
            }

            await tx.ledgerEntry.create({
              data: {
                organizationId: ctx.organization.id,
                residentId: checkout.residentId,
                type: LedgerEntryType.PAYMENT,
                amount: formatMoneyString(invoiceOffset.negated()),
                memo: `Deposit offset applied to unpaid invoices (checkout ${checkout.id})`,
                paymentId: netPayment.id,
              },
            });
          }

          const uninvoicedOffset = newlyNettedDues.minus(invoiceOffset);
          if (uninvoicedOffset.gt(0)) {
            await tx.ledgerEntry.create({
              data: {
                organizationId: ctx.organization.id,
                residentId: checkout.residentId,
                type: LedgerEntryType.PAYMENT,
                amount: formatMoneyString(uninvoicedOffset.negated()),
                memo: `Deposit offset applied to uninvoiced balance (checkout ${checkout.id})`,
              },
            });
          }
        }
      }

      const refundableBalance = calculateNetRefundableDeposit({
        depositTotal,
        deductionsTotal: deductionsTotal.plus(newlyNettedDues),
        priorRefundsTotal,
        unpaidDuesTotal: 0,
      });

      if (requestedRefund.gt(refundableBalance)) {
        throw new ConflictError(
          `Refund ₹${formatMoneyString(requestedRefund)} exceeds net refundable balance ₹${formatMoneyString(refundableBalance)}.`,
        );
      }

      let createdRefund = null;
      if (requestedRefund.gt(0)) {
        const refundStr = formatMoneyString(requestedRefund);
        createdRefund = await tx.refund.create({
          data: {
            checkoutId: checkout.id,
            amount: refundStr,
            status: RefundStatus.CONFIRMED,
            idempotencyKey: parsed.idempotencyKey,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            organizationId: ctx.organization.id,
            residentId: checkout.residentId,
            type: LedgerEntryType.REFUND,
            amount: formatMoneyString(requestedRefund.negated()),
            memo: `Security deposit refund settled (${parsed.idempotencyKey})`,
          },
        });
      }

      if (parsed.confirmPhysicalExit) {
        const openAllocs = await tx.bedAllocation.findMany({
          where: {
            residentId: checkout.residentId,
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          include: { bed: { select: { id: true, status: true } } },
        });

        for (const alloc of openAllocs) {
          await tx.bedAllocation.update({
            where: { id: alloc.id },
            data: {
              status: AllocationStatus.ENDED,
              endDate: checkout.departureDate,
            },
          });
          if (alloc.bed.status !== BedStatus.MAINTENANCE) {
            await tx.bed.update({
              where: { id: alloc.bed.id },
              data: { status: BedStatus.VACANT },
            });
          }
        }

        await tx.resident.update({
          where: { id: checkout.residentId },
          data: { status: ResidentStatus.CHECKED_OUT },
        });
      }

      const nextStatus = parsed.confirmPhysicalExit
        ? CheckoutStatus.CLOSED
        : requestedRefund.gt(0) || priorRefundsTotal.gt(0)
          ? CheckoutStatus.REFUNDED
          : CheckoutStatus.APPROVED;

      const totalNetted = toDecimal(checkout.unpaidDuesNetted).plus(
        newlyNettedDues,
      );

      await tx.checkout.update({
        where: { id: checkout.id },
        data: {
          status: nextStatus,
          settledById: ctx.user.id,
          unpaidDuesNetted: formatMoneyString(totalNetted),
        },
      });

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "CHECKOUT_SETTLED",
        entityType: "Checkout",
        entityId: checkout.id,
        summary: `Settled checkout for ${checkout.resident.firstName} ${checkout.resident.lastName} (dues netted ₹${formatMoneyString(newlyNettedDues)}, refund ₹${formatMoneyString(requestedRefund)}, status ${nextStatus}).`,
      });

      return { refund: createdRefund, idempotentReplay: false };
    });

    return result;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const replay = await db.refund.findUnique({
        where: { idempotencyKey: parsed.idempotencyKey },
      });
      if (replay) {
        return { refund: replay, idempotentReplay: true };
      }
    }
    throw err;
  }
}
