"use client";

import { InvoiceLineKind, InvoiceStatus } from "@prisma/client";
import {
  ClockAlert,
  Download,
  PlusCircle,
  Printer,
  ReceiptText,
  Search,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  addInvoiceLineAdjustmentAction,
  applyLateFeesAction,
  generateMonthlyInvoicesAction,
} from "@/app/actions/billing";
import type { ActionFeedback } from "@/app/actions/organizations";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";
import { formatINR } from "@/lib/money";

export interface BillingPropertyOption {
  id: string;
  name: string;
}

export interface InvoiceRowItem {
  id: string;
  number: string;
  propertyId: string;
  propertyName: string;
  residentId: string;
  residentName: string;
  residentEmail: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string | null;
  status: InvoiceStatus;
  subtotal: string;
  total: string;
  paidAmount: string;
  balanceDue: string;
  issuedAt: string | null;
  lines: Array<{
    id: string;
    kind: InvoiceLineKind;
    description: string;
    amount: string;
  }>;
}

const STATUS_BADGE: Record<
  InvoiceStatus,
  "default" | "secondary" | "warning" | "outline"
> = {
  DRAFT: "outline",
  ISSUED: "warning",
  PARTIALLY_PAID: "secondary",
  PAID: "default",
  VOID: "outline",
};

interface BillingViewProps {
  canWrite: boolean;
  properties: BillingPropertyOption[];
  invoices: InvoiceRowItem[];
}

export function BillingView({
  canWrite,
  properties,
  invoices,
}: BillingViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [propertyFilter, setPropertyFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [cycleOpen, setCycleOpen] = useState(false);
  const [lateFeeOpen, setLateFeeOpen] = useState(false);
  const [adjustInvoice, setAdjustInvoice] = useState<InvoiceRowItem | null>(
    null,
  );
  const [adjustKind, setAdjustKind] = useState<string>(InvoiceLineKind.FEE);

  const now = new Date();
  const defaultYear = now.getUTCFullYear();
  const defaultMonth = now.getUTCMonth() + 1;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (propertyFilter !== "ALL" && inv.propertyId !== propertyFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && inv.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inv.number.toLowerCase().includes(q) ||
        inv.residentName.toLowerCase().includes(q) ||
        inv.residentEmail.toLowerCase().includes(q)
      );
    });
  }, [invoices, propertyFilter, statusFilter, search]);

  const totals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let due = 0;
    for (const inv of filtered) {
      total += Number(inv.total);
      paid += Number(inv.paidAmount);
      due += Number(inv.balanceDue);
    }
    return {
      total: total.toFixed(2),
      paid: paid.toFixed(2),
      due: due.toFixed(2),
    };
  }, [filtered]);

  function handleGenerateCycle(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await generateMonthlyInvoicesAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setCycleOpen(false);
        router.refresh();
      }
    });
  }

  function handleAddAdjustment(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await addInvoiceLineAdjustmentAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setAdjustInvoice(null);
        router.refresh();
      }
    });
  }

  function handleApplyLateFees(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await applyLateFeesAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setLateFeeOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Billing &amp; Invoices
          </h1>
          <p className="text-sm text-muted-foreground">
            Generate idempotent monthly rent cycles with automatic mid-month
            proration and ledger postings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/payments"
          >
            <Wallet className="mr-2 h-4 w-4" />
            Payments &amp; Ledger
          </Link>
          {canWrite && properties.length > 0 ? (
            <>
              <Button
                onClick={() => setLateFeeOpen(true)}
                size="sm"
                variant="outline"
              >
                <ClockAlert className="mr-2 h-4 w-4" />
                Apply Late Fees
              </Button>
              <Button onClick={() => setCycleOpen(true)} size="sm">
                <PlusCircle className="mr-2 h-4 w-4" />
                Generate Monthly Cycle
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Filtered Invoices</CardDescription>
            <CardTitle className="text-2xl">{filtered.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Billed</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totals.total)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Collected (Confirmed)</CardDescription>
            <CardTitle className="text-2xl">{formatINR(totals.paid)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Balance Due</CardDescription>
            <CardTitle className="text-2xl">{formatINR(totals.due)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Invoice Register</CardTitle>
              <CardDescription>
                One invoice per resident per billing cycle; adjust fees or
                discounts with full ledger auditability.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Search invoices"
                  className="h-9 w-52 pl-8"
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Invoice # or resident"
                  value={search}
                />
              </div>
              <select
                aria-label="Filter by property"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setPropertyFilter(e.target.value)}
                value={propertyFilter}
              >
                <option value="ALL">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setStatusFilter(e.target.value)}
                value={statusFilter}
              >
                <option value="ALL">All Statuses</option>
                <option value={InvoiceStatus.ISSUED}>ISSUED</option>
                <option value={InvoiceStatus.PARTIALLY_PAID}>
                  PARTIALLY_PAID
                </option>
                <option value={InvoiceStatus.PAID}>PAID</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No invoices match your filter. Generate a monthly cycle to bill
              active residents.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-4">Invoice</th>
                    <th className="py-2.5 pr-4">Resident</th>
                    <th className="py-2.5 pr-4">Property</th>
                    <th className="py-2.5 pr-4">Cycle</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 pr-4 text-right">Due</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((inv) => (
                    <tr className="align-top" key={inv.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-medium">
                        {inv.number}
                        <div className="mt-0.5 text-[11px] font-sans text-muted-foreground">
                          {inv.lines.length} line item(s)
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          className="font-medium hover:underline"
                          href={`/residents/${inv.residentId}`}
                        >
                          {inv.residentName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {inv.residentEmail}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {inv.propertyName}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {inv.periodStart} to {inv.periodEnd}
                        {inv.dueDate ? (
                          <div className="mt-0.5 text-[11px]">
                            Due: {inv.dueDate}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={STATUS_BADGE[inv.status]}>
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-right font-medium tabular-nums">
                        {formatINR(inv.total)}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium tabular-nums">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={`/payments/ledger/${inv.residentId}`}
                          >
                            <ReceiptText className="mr-1 h-3.5 w-3.5" />
                            Ledger
                          </Link>
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={`/billing/${inv.id}/print`}
                          >
                            <Printer className="mr-1 h-3.5 w-3.5" />
                            Print
                          </Link>
                          <a
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            download
                            href={`/api/invoices/${inv.id}/pdf`}
                          >
                            <Download className="mr-1 h-3.5 w-3.5" />
                            PDF
                          </a>
                          {canWrite && inv.status !== InvoiceStatus.VOID ? (
                            <Button
                              onClick={() => setAdjustInvoice(inv)}
                              size="sm"
                              variant="secondary"
                            >
                              Adjust
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        description="Creates rent invoices for all active and reserved allocations overlapping the selected month. Existing cycle invoices are safely skipped."
        onClose={() => setCycleOpen(false)}
        open={cycleOpen}
        title="Generate Monthly Billing Cycle"
      >
        <form action={handleGenerateCycle} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cycle-property">Property</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={properties[0]?.id}
              id="cycle-property"
              name="propertyId"
              required
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cycle-year">Year</Label>
              <Input
                defaultValue={defaultYear}
                id="cycle-year"
                max={2100}
                min={2020}
                name="year"
                required
                type="number"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cycle-month">Month (1–12)</Label>
              <Input
                defaultValue={defaultMonth}
                id="cycle-month"
                max={12}
                min={1}
                name="month"
                required
                type="number"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setCycleOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Generating..." : "Run Billing Cycle"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description={
          adjustInvoice
            ? `Add a fee, discount, or adjustment to ${adjustInvoice.number} (${adjustInvoice.residentName}).`
            : undefined
        }
        onClose={() => setAdjustInvoice(null)}
        open={Boolean(adjustInvoice)}
        title="Invoice Line Adjustment"
      >
        {adjustInvoice ? (
          <form action={handleAddAdjustment} className="space-y-4">
            <input name="invoiceId" type="hidden" value={adjustInvoice.id} />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="adj-kind">Kind</Label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  id="adj-kind"
                  name="kind"
                  onChange={(e) => setAdjustKind(e.target.value)}
                  value={adjustKind}
                >
                  <option value={InvoiceLineKind.FEE}>FEE (+ charge)</option>
                  <option value={InvoiceLineKind.DISCOUNT}>
                    DISCOUNT (- credit)
                  </option>
                  <option value={InvoiceLineKind.ADJUSTMENT}>ADJUSTMENT</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adj-direction">Direction</Label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  defaultValue={
                    adjustKind === InvoiceLineKind.DISCOUNT ? "CREDIT" : "DEBIT"
                  }
                  id="adj-direction"
                  name="direction"
                >
                  <option value="DEBIT">DEBIT (Add charge)</option>
                  <option value="CREDIT">CREDIT (Reduce total)</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-desc">Description</Label>
              <Input
                id="adj-desc"
                name="description"
                placeholder="Electricity surcharge or early-bird discount"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-amount">Amount (INR)</Label>
              <Input
                id="adj-amount"
                name="amount"
                placeholder="500.00"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                onClick={() => setAdjustInvoice(null)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={isPending} type="submit">
                {isPending ? "Saving..." : "Apply Adjustment"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        description="Evaluates overdue ISSUED and PARTIALLY_PAID invoices using the property's due date, grace period, and cap without compounding existing fees."
        onClose={() => setLateFeeOpen(false)}
        open={lateFeeOpen}
        title="Apply Late Fees"
      >
        <form action={handleApplyLateFees} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="latefee-property">Property</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={properties[0]?.id}
              id="latefee-property"
              name="propertyId"
              required
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="latefee-asof">Evaluation date</Label>
            <Input
              defaultValue={now.toISOString().slice(0, 10)}
              id="latefee-asof"
              name="asOfDate"
              required
              type="date"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setLateFeeOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Applying..." : "Apply Late Fees"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
