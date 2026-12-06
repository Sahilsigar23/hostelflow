import { LedgerEntryType, PaymentStatus } from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { formatMoneyString, toDecimal } from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  type StaffContext,
} from "@/lib/permissions/guards";

export interface ResidentFinancialBalance {
  chargesTotal: string;
  paymentsTotal: string;
  adjustmentsTotal: string;
  rentBalanceDue: string;
  depositHeld: string;
  depositDeductions: string;
  refundsIssued: string;
  refundableDepositBalance: string;
  unallocatedPaymentCredit: string;
}

export function computeResidentBalancesFromLedger(params: {
  entries: Array<{ type: LedgerEntryType; amount: Decimal.Value }>;
  confirmedPaymentsTotal: Decimal.Value;
  allocatedPaymentsTotal: Decimal.Value;
}): ResidentFinancialBalance {
  let charges = new Decimal(0);
  let payments = new Decimal(0);
  let adjustments = new Decimal(0);
  let depositReceived = new Decimal(0);
  let depositDeductions = new Decimal(0);
  let refunds = new Decimal(0);

  for (const e of params.entries) {
    const amt = toDecimal(e.amount);
    switch (e.type) {
      case LedgerEntryType.CHARGE:
        charges = charges.plus(amt);
        break;
      case LedgerEntryType.PAYMENT:
        payments = payments.plus(amt.abs());
        break;
      case LedgerEntryType.ADJUSTMENT:
        adjustments = adjustments.plus(amt);
        break;
      case LedgerEntryType.DEPOSIT_RECEIVED:
        depositReceived = depositReceived.plus(amt);
        break;
      case LedgerEntryType.DEPOSIT_DEDUCTION:
        depositDeductions = depositDeductions.plus(amt.abs());
        break;
      case LedgerEntryType.REFUND:
        refunds = refunds.plus(amt.abs());
        break;
    }
  }

  const rentBalanceDue = charges.minus(payments).plus(adjustments);
  const refundableDepositBalance = depositReceived
    .minus(depositDeductions)
    .minus(refunds);
  const unallocatedCredit = toDecimal(params.confirmedPaymentsTotal).minus(
    toDecimal(params.allocatedPaymentsTotal),
  );

  return {
    chargesTotal: formatMoneyString(charges),
    paymentsTotal: formatMoneyString(payments),
    adjustmentsTotal: formatMoneyString(adjustments),
    rentBalanceDue: formatMoneyString(rentBalanceDue),
    depositHeld: formatMoneyString(depositReceived),
    depositDeductions: formatMoneyString(depositDeductions),
    refundsIssued: formatMoneyString(refunds),
    refundableDepositBalance: formatMoneyString(
      refundableDepositBalance.lt(0) ? 0 : refundableDepositBalance,
    ),
    unallocatedPaymentCredit: formatMoneyString(
      unallocatedCredit.lt(0) ? 0 : unallocatedCredit,
    ),
  };
}

export async function getResidentLedgerForStaff(
  ctx: StaffContext,
  residentId: string,
) {
  if (!hasStaffCapability(ctx.role, "billing:read")) {
    throw new ForbiddenError("Billing and ledger read permission required");
  }

  const resident = await db.resident.findFirst({
    where: {
      id: residentId,
      organizationId: ctx.organization.id,
    },
    include: {
      property: { select: { id: true, name: true } },
      deposit: true,
    },
  });

  if (!resident) {
    throw new NotFoundError("Resident not found");
  }
  if (!ctx.allowedPropertyIds.includes(resident.propertyId)) {
    throw new ForbiddenError("Resident is outside your authorized scope");
  }

  const [entries, confirmedPayments, allocations] = await Promise.all([
    db.ledgerEntry.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: resident.id,
      },
      include: {
        invoice: { select: { number: true } },
        payment: { select: { id: true, method: true, status: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.payment.findMany({
      where: {
        organizationId: ctx.organization.id,
        residentId: resident.id,
        status: PaymentStatus.CONFIRMED,
      },
      select: { amount: true },
    }),
    db.paymentAllocation.findMany({
      where: {
        payment: {
          organizationId: ctx.organization.id,
          residentId: resident.id,
          status: PaymentStatus.CONFIRMED,
        },
      },
      select: { amount: true },
    }),
  ]);

  const confirmedPaymentsTotal = confirmedPayments.reduce(
    (sum, p) => sum.plus(toDecimal(p.amount)),
    new Decimal(0),
  );
  const allocatedPaymentsTotal = allocations.reduce(
    (sum, a) => sum.plus(toDecimal(a.amount)),
    new Decimal(0),
  );

  const summary = computeResidentBalancesFromLedger({
    entries: entries.map((e) => ({
      type: e.type,
      amount: e.amount.toString(),
    })),
    confirmedPaymentsTotal,
    allocatedPaymentsTotal,
  });

  return {
    resident: {
      id: resident.id,
      name: `${resident.firstName} ${resident.lastName}`,
      email: resident.email,
      propertyName: resident.property.name,
      depositRecordAmount: resident.deposit
        ? resident.deposit.amount.toString()
        : "0.00",
    },
    summary,
    entries: entries.map((e) => ({
      id: e.id,
      type: e.type,
      amount: e.amount.toString(),
      memo: e.memo,
      invoiceNumber: e.invoice?.number ?? null,
      paymentMethod: e.payment?.method ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}
