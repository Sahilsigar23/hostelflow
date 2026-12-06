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
  createExpenseSchema,
  type CreateExpenseInput,
} from "@/lib/validations/finance";

export async function listScopedExpenses(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "expenses:read")) {
    throw new ForbiddenError("Expense read permission required");
  }

  const [expenses, properties] = await Promise.all([
    db.expense.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
      },
      include: {
        property: { select: { id: true, name: true } },
        createdBy: { select: { name: true, email: true } },
      },
      orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }],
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

  const totalExpenses = expenses.reduce(
    (sum, e) => sum.plus(toDecimal(e.amount)),
    new Decimal(0),
  );

  return {
    properties,
    totalExpenses: formatMoneyString(totalExpenses),
    expenses: expenses.map((e) => ({
      id: e.id,
      propertyId: e.propertyId,
      propertyName: e.property.name,
      category: e.category,
      vendor: e.vendor,
      amount: e.amount.toString(),
      spentOn: e.spentOn.toISOString().slice(0, 10),
      note: e.note,
      createdBy: e.createdBy?.name ?? e.createdBy?.email ?? "System",
    })),
  };
}

export async function createExpense(
  ctx: StaffContext,
  input: CreateExpenseInput,
) {
  if (!hasStaffCapability(ctx.role, "expenses:write")) {
    throw new ForbiddenError("Expense write permission required");
  }

  const parsed = createExpenseSchema.parse(input);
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
      throw new NotFoundError("Active property not found");
    }

    const expense = await tx.expense.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        createdById: ctx.user.id,
        category: parsed.category,
        vendor: parsed.vendor,
        amount: parsed.amount,
        spentOn: new Date(`${parsed.spentOn}T00:00:00.000Z`),
        note: parsed.note || null,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "EXPENSE_RECORDED",
      entityType: "Expense",
      entityId: expense.id,
      summary: `Recorded ₹${parsed.amount} expense (${parsed.category} - ${parsed.vendor}) for ${property.name}.`,
    });

    return expense;
  });
}
