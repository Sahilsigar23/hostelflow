import {
  AllocationStatus,
  BedStatus,
  InvoiceStatus,
  PaymentStatus,
  StaffRole,
  TicketStatus,
} from "@prisma/client";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { formatMoneyString, toDecimal } from "@/lib/money";
import {
  ForbiddenError,
  hasStaffCapability,
  type StaffContext,
} from "@/lib/permissions/guards";

/**
 * Escapes a value for CSV output and prefixes leading formula characters
 * (=, +, -, @, tab, CR) with a single quote to mitigate spreadsheet injection.
 */
export function csvEscape(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n']/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function buildCsvDocument(
  headers: string[],
  rows: Array<Array<unknown>>,
): string {
  const lines = [headers.map((h) => csvEscape(h)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => csvEscape(cell)).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export interface PropertyOccupancyStat {
  propertyId: string;
  propertyName: string;
  totalBeds: number;
  occupied: number;
  reserved: number;
  vacant: number;
  maintenance: number;
  occupancyPct: number;
}

export interface MonthlyCashflowPoint {
  month: string;
  billed: number;
  collected: number;
  expenses: number;
}

export interface OpenDueItem {
  invoiceId: string;
  invoiceNumber: string;
  residentId: string;
  residentName: string;
  propertyId: string;
  propertyName: string;
  periodStart: string;
  status: InvoiceStatus;
  total: string;
  paid: string;
  due: string;
}

export interface ExpenseCategoryStat {
  category: string;
  total: string;
  count: number;
}

export async function getOperationalAnalytics(
  ctx: StaffContext,
  options?: { propertyId?: string },
) {
  if (
    options?.propertyId &&
    !ctx.allowedPropertyIds.includes(options.propertyId)
  ) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const targetPropertyIds = options?.propertyId
    ? [options.propertyId]
    : ctx.allowedPropertyIds;

  const canViewFinance =
    hasStaffCapability(ctx.role, "billing:read") ||
    hasStaffCapability(ctx.role, "reports:read");

  const [beds, activeAllocations, openTicketsCount] = await Promise.all([
    db.bed.findMany({
      where: {
        propertyId: { in: targetPropertyIds },
        archivedAt: null,
        property: { archivedAt: null },
      },
      select: {
        id: true,
        status: true,
        propertyId: true,
      },
    }),
    db.bedAllocation.findMany({
      where: {
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        bed: {
          propertyId: { in: targetPropertyIds },
          archivedAt: null,
        },
      },
      select: {
        bedId: true,
        status: true,
        bed: { select: { propertyId: true } },
      },
    }),
    db.ticket.count({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: targetPropertyIds },
        ...(ctx.role === StaffRole.MAINTENANCE
          ? { assigneeId: ctx.user.id }
          : {}),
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
  ]);

  const allocByBed = new Map<string, AllocationStatus>();
  for (const alloc of activeAllocations) {
    allocByBed.set(alloc.bedId, alloc.status);
  }

  const targetProperties = ctx.allowedProperties.filter((p) =>
    targetPropertyIds.includes(p.id),
  );

  const occupancyByProperty: PropertyOccupancyStat[] = targetProperties.map(
    (prop) => {
      const propBeds = beds.filter((b) => b.propertyId === prop.id);
      let occupied = 0;
      let reserved = 0;
      let maintenance = 0;
      let vacant = 0;

      for (const b of propBeds) {
        if (b.status === BedStatus.MAINTENANCE) {
          maintenance += 1;
          continue;
        }
        const allocStatus = allocByBed.get(b.id);
        if (allocStatus === AllocationStatus.ACTIVE) {
          occupied += 1;
        } else if (allocStatus === AllocationStatus.RESERVED) {
          reserved += 1;
        } else {
          vacant += 1;
        }
      }

      const sellableCapacity = occupied + reserved + vacant;
      const occupancyPct =
        sellableCapacity > 0
          ? Math.round((occupied / sellableCapacity) * 100)
          : 0;

      return {
        propertyId: prop.id,
        propertyName: prop.name,
        totalBeds: propBeds.length,
        occupied,
        reserved,
        vacant,
        maintenance,
        occupancyPct,
      };
    },
  );

  const totalBeds = beds.length;
  const occupiedCount = occupancyByProperty.reduce((s, p) => s + p.occupied, 0);
  const reservedCount = occupancyByProperty.reduce((s, p) => s + p.reserved, 0);
  const maintenanceCount = occupancyByProperty.reduce(
    (s, p) => s + p.maintenance,
    0,
  );
  const sellableVacantCount = occupancyByProperty.reduce(
    (s, p) => s + p.vacant,
    0,
  );

  let totalBilled = "0.00";
  let totalCollected = "0.00";
  let totalOutstandingDue = "0.00";
  let totalExpenses = "0.00";
  let totalSecurityDeposits = "0.00";
  let openDues: OpenDueItem[] = [];
  let expenseByCategory: ExpenseCategoryStat[] = [];
  let monthlyCashflow: MonthlyCashflowPoint[] = [];

  if (canViewFinance) {
    const [invoices, confirmedPayments, expenses, deposits] = await Promise.all(
      [
        db.invoice.findMany({
          where: {
            organizationId: ctx.organization.id,
            propertyId: { in: targetPropertyIds },
          },
          include: {
            property: { select: { id: true, name: true } },
            resident: {
              select: { id: true, firstName: true, lastName: true },
            },
            allocations: {
              where: { payment: { status: PaymentStatus.CONFIRMED } },
              select: { amount: true },
            },
          },
          orderBy: { periodStart: "asc" },
        }),
        db.payment.findMany({
          where: {
            organizationId: ctx.organization.id,
            status: PaymentStatus.CONFIRMED,
            resident: { propertyId: { in: targetPropertyIds } },
          },
          select: {
            amount: true,
            receivedAt: true,
            createdAt: true,
          },
        }),
        db.expense.findMany({
          where: {
            organizationId: ctx.organization.id,
            propertyId: { in: targetPropertyIds },
          },
          select: {
            category: true,
            amount: true,
            spentOn: true,
          },
        }),
        db.securityDeposit.findMany({
          where: {
            resident: {
              organizationId: ctx.organization.id,
              propertyId: { in: targetPropertyIds },
            },
          },
          select: { amount: true },
        }),
      ],
    );

    let billedAcc = new Decimal(0);
    let dueAcc = new Decimal(0);
    const duesList: OpenDueItem[] = [];
    const monthBuckets = new Map<
      string,
      { billed: Decimal; collected: Decimal; expenses: Decimal }
    >();

    function getBucket(ym: string) {
      let existing = monthBuckets.get(ym);
      if (!existing) {
        existing = {
          billed: new Decimal(0),
          collected: new Decimal(0),
          expenses: new Decimal(0),
        };
        monthBuckets.set(ym, existing);
      }
      return existing;
    }

    for (const inv of invoices) {
      const invTotal = toDecimal(inv.total);
      const paid = inv.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.amount)),
        new Decimal(0),
      );
      const due = invTotal.minus(paid);

      if (inv.status !== InvoiceStatus.VOID) {
        billedAcc = billedAcc.plus(invTotal);
        const ym = inv.periodStart.toISOString().slice(0, 7);
        getBucket(ym).billed = getBucket(ym).billed.plus(invTotal);
      }

      if (
        (inv.status === InvoiceStatus.ISSUED ||
          inv.status === InvoiceStatus.PARTIALLY_PAID) &&
        due.gt(0)
      ) {
        dueAcc = dueAcc.plus(due);
        duesList.push({
          invoiceId: inv.id,
          invoiceNumber: inv.number,
          residentId: inv.resident.id,
          residentName: `${inv.resident.firstName} ${inv.resident.lastName}`,
          propertyId: inv.property.id,
          propertyName: inv.property.name,
          periodStart: inv.periodStart.toISOString().slice(0, 10),
          status: inv.status,
          total: formatMoneyString(invTotal),
          paid: formatMoneyString(paid),
          due: formatMoneyString(due),
        });
      }
    }

    let collectedAcc = new Decimal(0);
    for (const p of confirmedPayments) {
      const amt = toDecimal(p.amount);
      collectedAcc = collectedAcc.plus(amt);
      const dt = p.receivedAt ?? p.createdAt;
      const ym = dt.toISOString().slice(0, 7);
      getBucket(ym).collected = getBucket(ym).collected.plus(amt);
    }

    let expenseAcc = new Decimal(0);
    const catTotals = new Map<string, { total: Decimal; count: number }>();
    for (const exp of expenses) {
      const amt = toDecimal(exp.amount);
      expenseAcc = expenseAcc.plus(amt);
      const ym = exp.spentOn.toISOString().slice(0, 7);
      getBucket(ym).expenses = getBucket(ym).expenses.plus(amt);

      const prev = catTotals.get(exp.category) ?? {
        total: new Decimal(0),
        count: 0,
      };
      catTotals.set(exp.category, {
        total: prev.total.plus(amt),
        count: prev.count + 1,
      });
    }

    const depositsAcc = deposits.reduce(
      (sum, d) => sum.plus(toDecimal(d.amount)),
      new Decimal(0),
    );

    totalBilled = formatMoneyString(billedAcc);
    totalCollected = formatMoneyString(collectedAcc);
    totalOutstandingDue = formatMoneyString(dueAcc);
    totalExpenses = formatMoneyString(expenseAcc);
    totalSecurityDeposits = formatMoneyString(depositsAcc);
    openDues = duesList;

    expenseByCategory = Array.from(catTotals.entries())
      .map(([category, info]) => ({
        category,
        total: formatMoneyString(info.total),
        count: info.count,
      }))
      .sort((a, b) => Number(b.total) - Number(a.total));

    monthlyCashflow = Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, vals]) => ({
        month,
        billed: Number(vals.billed.toFixed(2)),
        collected: Number(vals.collected.toFixed(2)),
        expenses: Number(vals.expenses.toFixed(2)),
      }));
  }

  return {
    canViewFinance,
    totalBeds,
    occupiedCount,
    reservedCount,
    maintenanceCount,
    sellableVacantCount,
    openTicketsCount,
    totalBilled,
    totalCollected,
    totalOutstandingDue,
    totalExpenses,
    totalSecurityDeposits,
    occupancyByProperty,
    openDues,
    expenseByCategory,
    monthlyCashflow,
  };
}

export type ExportReportType =
  "occupancy" | "dues" | "collections" | "expenses";

export interface TabularReportData {
  baseFilename: string;
  sheetName: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}

export async function getReportTabularData(
  ctx: StaffContext,
  type: ExportReportType,
  options?: { propertyId?: string },
): Promise<TabularReportData> {
  if (!hasStaffCapability(ctx.role, "reports:read")) {
    throw new ForbiddenError("Report export permission required");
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
  const scopeLabel = options?.propertyId
    ? `Organization: ${ctx.organization.name} | Filtered Property`
    : `Organization: ${ctx.organization.name} | All Authorized Properties`;

  if (type === "occupancy") {
    const beds = await db.bed.findMany({
      where: {
        propertyId: { in: targetPropertyIds },
        archivedAt: null,
        property: { archivedAt: null },
      },
      include: {
        property: { select: { name: true } },
        room: {
          include: {
            floor: { include: { building: { select: { name: true } } } },
            roomType: { select: { name: true } },
          },
        },
        allocations: {
          where: {
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          include: {
            resident: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: [{ property: { name: "asc" } }, { code: "asc" }],
    });

    const rows = beds.map((b) => {
      const alloc = b.allocations[0];
      const effectiveState =
        b.status === BedStatus.MAINTENANCE
          ? "MAINTENANCE"
          : alloc
            ? alloc.status
            : "VACANT";
      return [
        b.property.name,
        b.room.floor.building.name,
        b.room.floor.name,
        b.room.number,
        b.room.roomType.name,
        b.code,
        effectiveState,
        b.monthlyRent.toString(),
        alloc ? `${alloc.resident.firstName} ${alloc.resident.lastName}` : "",
      ];
    });

    return {
      baseFilename: "hostelflow-occupancy",
      sheetName: "Occupancy",
      title: "HostelFlow - Occupancy & Bed Inventory",
      subtitle: scopeLabel,
      headers: [
        "Property",
        "Building",
        "Floor",
        "Room",
        "Room Type",
        "Bed Code",
        "Status",
        "Monthly Rent (INR)",
        "Current Resident",
      ],
      rows,
    };
  }

  if (type === "dues") {
    const analytics = await getOperationalAnalytics(ctx, options);
    const rows = analytics.openDues.map((d) => [
      d.invoiceNumber,
      d.propertyName,
      d.residentName,
      d.periodStart,
      d.status,
      d.total,
      d.paid,
      d.due,
    ]);

    return {
      baseFilename: "hostelflow-dues",
      sheetName: "Open Dues",
      title: "HostelFlow - Defaulters & Outstanding Dues",
      subtitle: scopeLabel,
      headers: [
        "Invoice #",
        "Property",
        "Resident",
        "Cycle Start",
        "Status",
        "Billed (INR)",
        "Paid (INR)",
        "Balance Due (INR)",
      ],
      rows,
    };
  }

  if (type === "collections") {
    const payments = await db.payment.findMany({
      where: {
        organizationId: ctx.organization.id,
        resident: { propertyId: { in: targetPropertyIds } },
      },
      include: {
        resident: {
          include: { property: { select: { name: true } } },
        },
        allocations: {
          include: { invoice: { select: { number: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const rows = payments.map((p) => [
      (p.receivedAt ?? p.createdAt).toISOString().slice(0, 10),
      p.resident.property.name,
      `${p.resident.firstName} ${p.resident.lastName}`,
      p.method,
      p.status,
      p.amount.toString(),
      p.allocations.map((a) => a.invoice.number).join("; "),
      p.idempotencyKey,
      p.note ?? "",
    ]);

    return {
      baseFilename: "hostelflow-collections",
      sheetName: "Collections",
      title: "HostelFlow - Payment Collections Ledger",
      subtitle: scopeLabel,
      headers: [
        "Date",
        "Property",
        "Resident",
        "Method",
        "Status",
        "Amount (INR)",
        "Applied Invoices",
        "Idempotency Key",
        "Note",
      ],
      rows,
    };
  }

  const expenses = await db.expense.findMany({
    where: {
      organizationId: ctx.organization.id,
      propertyId: { in: targetPropertyIds },
    },
    include: {
      property: { select: { name: true } },
      createdBy: { select: { name: true, email: true } },
    },
    orderBy: { spentOn: "desc" },
  });

  const rows = expenses.map((e) => [
    e.spentOn.toISOString().slice(0, 10),
    e.property.name,
    e.category,
    e.vendor,
    e.amount.toString(),
    e.createdBy?.name ?? e.createdBy?.email ?? "System",
    e.note ?? "",
  ]);

  return {
    baseFilename: "hostelflow-expenses",
    sheetName: "Expenses",
    title: "HostelFlow - Operating Expenses Register",
    subtitle: scopeLabel,
    headers: [
      "Spent On",
      "Property",
      "Category",
      "Vendor",
      "Amount (INR)",
      "Logged By",
      "Note",
    ],
    rows,
  };
}

export async function generateReportCsv(
  ctx: StaffContext,
  type: ExportReportType,
  options?: { propertyId?: string },
): Promise<{ filename: string; csv: string }> {
  const report = await getReportTabularData(ctx, type, options);
  return {
    filename: `${report.baseFilename}.csv`,
    csv: buildCsvDocument(report.headers, report.rows),
  };
}
