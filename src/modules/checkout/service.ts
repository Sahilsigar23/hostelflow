import {
  AllocationStatus,
  BedStatus,
  CheckoutStatus,
  LedgerEntryType,
  Prisma,
  RefundStatus,
  ResidentStatus,
} from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { formatMoneyString, toDecimal } from "@/lib/money";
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
        deductions: true,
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

  return {
    eligibleResidents: activeResidents.map((r) => ({
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      propertyName: r.property.name,
      noticePeriodDays: r.property.noticePeriodDays,
      depositAmount: r.deposit ? r.deposit.amount.toString() : "0.00",
      status: r.status,
    })),
    checkouts: checkouts.map((c) => {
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
      const refundableBalance = depositTotal
        .minus(deductionsTotal)
        .minus(refundsTotal);

      return {
        id: c.id,
        residentId: c.residentId,
        residentName: `${c.resident.firstName} ${c.resident.lastName}`,
        residentStatus: c.resident.status,
        propertyName: c.resident.property.name,
        noticeDate: c.noticeDate.toISOString().slice(0, 10),
        departureDate: c.departureDate.toISOString().slice(0, 10),
        status: c.status,
        depositTotal: formatMoneyString(depositTotal),
        deductionsTotal: formatMoneyString(deductionsTotal),
        refundsTotal: formatMoneyString(refundsTotal),
        refundableBalance: formatMoneyString(
          refundableBalance.lt(0) ? 0 : refundableBalance,
        ),
        deductions: c.deductions.map((d) => ({
          id: d.id,
          amount: d.amount.toString(),
          reason: d.reason,
        })),
        refunds: c.refunds.map((r) => ({
          id: r.id,
          amount: r.amount.toString(),
          status: r.status,
          idempotencyKey: r.idempotencyKey,
        })),
      };
    }),
  };
}

export async function initiateCheckoutNotice(
  ctx: StaffContext,
  input: InitiateCheckoutInput,
) {
  if (!hasStaffCapability(ctx.role, "checkout:write")) {
    throw new ForbiddenError("Checkout write permission required");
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
  if (!hasStaffCapability(ctx.role, "checkout:write")) {
    throw new ForbiddenError("Checkout write permission required");
  }

  const parsed = addDeductionSchema.parse(input);

  return db.$transaction(async (tx) => {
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
    if (checkout.status === CheckoutStatus.CLOSED) {
      throw new ConflictError("Cannot add deductions to a closed checkout.");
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
    const addAmt = toDecimal(parsed.amount);

    if (currentDeductions.plus(currentRefunds).plus(addAmt).gt(depositTotal)) {
      throw new ConflictError(
        `Deduction exceeds remaining security deposit (held: ₹${formatMoneyString(depositTotal)}).`,
      );
    }

    const deduction = await tx.depositDeduction.create({
      data: {
        checkoutId: checkout.id,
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
 * Approves checkout settlement, issues an idempotent refund strictly capped at the
 * remaining refundable deposit balance inside a locked transaction, and optionally completes
 * physical exit (closing open BedAllocation and releasing the Bed).
 */
export async function settleCheckoutAndRefund(
  ctx: StaffContext,
  input: SettleCheckoutInput,
) {
  if (!hasStaffCapability(ctx.role, "checkout:write")) {
    throw new ForbiddenError("Checkout settlement permission required");
  }

  const parsed = settleCheckoutSchema.parse(input);

  const existingRefund = await db.refund.findUnique({
    where: { idempotencyKey: parsed.idempotencyKey },
  });
  if (existingRefund) {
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
      const refundableBalance = depositTotal
        .minus(deductionsTotal)
        .minus(priorRefundsTotal);

      const requestedRefund = toDecimal(parsed.refundAmount);
      if (requestedRefund.gt(refundableBalance)) {
        throw new ConflictError(
          `Refund ₹${formatMoneyString(requestedRefund)} exceeds refundable balance ₹${formatMoneyString(refundableBalance.lt(0) ? 0 : refundableBalance)}.`,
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
        : requestedRefund.gt(0)
          ? CheckoutStatus.REFUNDED
          : CheckoutStatus.APPROVED;

      await tx.checkout.update({
        where: { id: checkout.id },
        data: { status: nextStatus },
      });

      await writeAuditLog(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        action: "CHECKOUT_SETTLED",
        entityType: "Checkout",
        entityId: checkout.id,
        summary: `Settled checkout for ${checkout.resident.firstName} ${checkout.resident.lastName} (refund ₹${formatMoneyString(requestedRefund)}, status ${nextStatus}).`,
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
