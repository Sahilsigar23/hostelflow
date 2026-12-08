"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/lib/money";
import type {
  ExpenseCategoryStat,
  OpenDueItem,
  PropertyOccupancyStat,
} from "@/modules/reports/service";

interface ReportsViewProps {
  properties: Array<{ id: string; name: string }>;
  occupancyByProperty: PropertyOccupancyStat[];
  openDues: OpenDueItem[];
  expenseByCategory: ExpenseCategoryStat[];
  totalBilled: string;
  totalCollected: string;
  totalOutstandingDue: string;
  totalExpenses: string;
}

const EXPORT_CARDS = [
  {
    type: "occupancy",
    title: "Occupancy & Bed Inventory",
    description:
      "Every bed across authorized properties with room type, monthly rent, and occupant.",
  },
  {
    type: "dues",
    title: "Defaulters & Outstanding Dues",
    description:
      "All ISSUED and PARTIALLY_PAID invoices with remaining balance due.",
  },
  {
    type: "collections",
    title: "Payment Collections Ledger",
    description:
      "Transaction history, methods, statuses, applied invoices, and idempotency keys.",
  },
  {
    type: "expenses",
    title: "Operating Expenses Register",
    description:
      "Categorized vendor spend by property with date and recording staff.",
  },
] as const;

export function ReportsView({
  properties,
  occupancyByProperty,
  openDues,
  expenseByCategory,
  totalBilled,
  totalCollected,
  totalOutstandingDue,
  totalExpenses,
}: ReportsViewProps) {
  const [propertyId, setPropertyId] = useState("ALL");

  const filteredOccupancy = useMemo(
    () =>
      propertyId === "ALL"
        ? occupancyByProperty
        : occupancyByProperty.filter((p) => p.propertyId === propertyId),
    [occupancyByProperty, propertyId],
  );

  const filteredDues = useMemo(
    () =>
      propertyId === "ALL"
        ? openDues
        : openDues.filter((d) => d.propertyId === propertyId),
    [openDues, propertyId],
  );

  function exportHref(type: string, format: "csv" | "xlsx" | "pdf" = "csv") {
    const params = new URLSearchParams();
    if (propertyId !== "ALL") {
      params.set("propertyId", propertyId);
    }
    if (format !== "csv") {
      params.set("format", format);
    }
    const qs = params.toString();
    return qs ? `/api/exports/${type}?${qs}` : `/api/exports/${type}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Reports &amp; Exports
          </h1>
          <p className="text-sm text-muted-foreground">
            Analyze occupancy, overdue dues, collections, and expenses with
            tenant-scoped CSV, Excel, and PDF downloads.
          </p>
        </div>

        <select
          aria-label="Scope reports by property"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          onChange={(e) => setPropertyId(e.target.value)}
          value={propertyId}
        >
          <option value="ALL">All Authorized Properties</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Billed</CardDescription>
            <CardTitle className="text-2xl">{formatINR(totalBilled)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Confirmed Collected</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totalCollected)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Dues</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totalOutstandingDue)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Operating Expenses</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totalExpenses)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {EXPORT_CARDS.map((card) => (
          <Card key={card.type}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileSpreadsheet className="h-4 w-4 text-primary" />
                  <span>{card.title}</span>
                </CardTitle>
                <CardDescription className="mt-1">
                  {card.description}
                </CardDescription>
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                <a
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  download
                  href={exportHref(card.type, "csv")}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  CSV
                </a>
                <a
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  download
                  href={exportHref(card.type, "xlsx")}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Excel
                </a>
                <a
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  download
                  href={exportHref(card.type, "pdf")}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  PDF
                </a>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Occupancy by Property</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Property</th>
                  <th className="py-2 pr-4 text-right">Total Beds</th>
                  <th className="py-2 pr-4 text-right">Occupied</th>
                  <th className="py-2 pr-4 text-right">Reserved</th>
                  <th className="py-2 pr-4 text-right">Vacant</th>
                  <th className="py-2 pr-4 text-right">Maintenance</th>
                  <th className="py-2 text-right">Occupancy %</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredOccupancy.map((row) => (
                  <tr key={row.propertyId}>
                    <td className="py-2.5 pr-4 font-medium">
                      {row.propertyName}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {row.totalBeds}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {row.occupied}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {row.reserved}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {row.vacant}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {row.maintenance}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">
                      {row.occupancyPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Open Dues / Defaulters ({filteredDues.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {filteredDues.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Zero overdue or unpaid invoices in scope.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">Resident</th>
                      <th className="py-2 pr-3">Invoice</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredDues.map((d) => (
                      <tr key={d.invoiceId}>
                        <td className="py-2 pr-3">
                          <Link
                            className="font-medium hover:underline"
                            href={`/payments/ledger/${d.residentId}`}
                          >
                            {d.residentName}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {d.propertyName}
                          </div>
                        </td>
                        <td className="py-2 pr-3 font-mono text-xs">
                          {d.invoiceNumber}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant="warning">{d.status}</Badge>
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {formatINR(d.due)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Expenses by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {expenseByCategory.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No operating expenses logged yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3 text-right">Entries</th>
                      <th className="py-2 text-right">Total Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {expenseByCategory.map((c) => (
                      <tr key={c.category}>
                        <td className="py-2 pr-3 font-medium">{c.category}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {c.count}
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {formatINR(c.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
