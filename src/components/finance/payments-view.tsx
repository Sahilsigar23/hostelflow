"use client";

import { PaymentMethod, PaymentStatus } from "@prisma/client";
import {
  CheckCircle2,
  PlusCircle,
  Printer,
  ReceiptText,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  recordPaymentAction,
  recordSecurityDepositAction,
  updatePaymentStatusAction,
} from "@/app/actions/payments";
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

export interface PaymentResidentOption {
  id: string;
  name: string;
  email: string;
  propertyName: string;
}

export interface OpenInvoiceOption {
  id: string;
  number: string;
  residentId: string;
  balanceDue: string;
}

export interface PaymentRowItem {
  id: string;
  residentId: string;
  residentName: string;
  propertyName: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  status: PaymentStatus;
  method: PaymentMethod;
  idempotencyKey: string;
  receivedAt: string | null;
  createdAt: string;
  note: string | null;
  invoiceNumbers: string[];
}

const STATUS_BADGE: Record<
  PaymentStatus,
  "success" | "warning" | "destructive" | "outline"
> = {
  CONFIRMED: "success",
  PENDING: "warning",
  FAILED: "destructive",
  REVERSED: "outline",
};

interface PaymentsViewProps {
  canWrite: boolean;
  residents: PaymentResidentOption[];
  openInvoices: OpenInvoiceOption[];
  payments: PaymentRowItem[];
}

function makeIdempotencyKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function PaymentsView({
  canWrite,
  residents,
  openInvoices,
  payments,
}: PaymentsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [selectedResidentId, setSelectedResidentId] = useState(
    residents[0]?.id ?? "",
  );
  const [idemKey, setIdemKey] = useState(() => makeIdempotencyKey("pay"));

  const residentOpenInvoices = useMemo(
    () => openInvoices.filter((inv) => inv.residentId === selectedResidentId),
    [openInvoices, selectedResidentId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.residentName.toLowerCase().includes(q) ||
        p.idempotencyKey.toLowerCase().includes(q) ||
        p.invoiceNumbers.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [payments, statusFilter, search]);

  const totals = useMemo(() => {
    let confirmed = 0;
    let pending = 0;
    for (const p of filtered) {
      if (p.status === PaymentStatus.CONFIRMED) confirmed += Number(p.amount);
      if (p.status === PaymentStatus.PENDING) pending += Number(p.amount);
    }
    return {
      confirmed: confirmed.toFixed(2),
      pending: pending.toFixed(2),
    };
  }, [filtered]);

  function openNewPaymentDialog() {
    setIdemKey(makeIdempotencyKey("pay"));
    setPaymentOpen(true);
  }

  function handleRecordPayment(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await recordPaymentAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setPaymentOpen(false);
        router.refresh();
      }
    });
  }

  function handleRecordDeposit(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await recordSecurityDepositAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setDepositOpen(false);
        router.refresh();
      }
    });
  }

  function handleTransition(
    paymentId: string,
    status: "CONFIRMED" | "FAILED" | "REVERSED",
  ) {
    setFeedback({});
    const fd = new FormData();
    fd.set("paymentId", paymentId);
    fd.set("status", status);
    startTransition(async () => {
      const res = await updatePaymentStatusAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Payments &amp; Ledger
          </h1>
          <p className="text-sm text-muted-foreground">
            Idempotent rent payments with explicit confirmation states and
            segregated security deposits.
          </p>
        </div>

        {canWrite && residents.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setDepositOpen(true)}
              size="sm"
              variant="outline"
            >
              <ShieldCheck className="mr-2 h-4 w-4" />
              Record Security Deposit
            </Button>
            <Button onClick={openNewPaymentDialog} size="sm">
              <PlusCircle className="mr-2 h-4 w-4" />
              Record Payment
            </Button>
          </div>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Transactions Shown</CardDescription>
            <CardTitle className="text-2xl">{filtered.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Confirmed Collections</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totals.confirmed)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Confirmation</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(totals.pending)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Payment Ledger</CardTitle>
              <CardDescription>
                Only CONFIRMED payments reduce invoice dues; unconfirmed
                transfers stay PENDING until verified.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Search payments"
                  className="h-9 w-56 pl-8"
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Resident, key, or invoice #"
                  value={search}
                />
              </div>
              <select
                aria-label="Filter payments by status"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setStatusFilter(e.target.value)}
                value={statusFilter}
              >
                <option value="ALL">All Statuses</option>
                <option value={PaymentStatus.CONFIRMED}>CONFIRMED</option>
                <option value={PaymentStatus.PENDING}>PENDING</option>
                <option value={PaymentStatus.FAILED}>FAILED</option>
                <option value={PaymentStatus.REVERSED}>REVERSED</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No payment transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-4">Resident</th>
                    <th className="py-2.5 pr-4">Method &amp; Key</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Applied To</th>
                    <th className="py-2.5 pr-4 text-right">Amount</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((p) => (
                    <tr className="align-top" key={p.id}>
                      <td className="py-3 pr-4">
                        <Link
                          className="font-medium hover:underline"
                          href={`/payments/ledger/${p.residentId}`}
                        >
                          {p.residentName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {p.propertyName}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium">{p.method}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {p.idempotencyKey}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={STATUS_BADGE[p.status]}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {p.invoiceNumbers.length > 0
                          ? p.invoiceNumbers.join(", ")
                          : p.status === PaymentStatus.CONFIRMED &&
                              Number(p.unallocatedAmount) > 0
                            ? `Credit: ${formatINR(p.unallocatedAmount)}`
                            : "—"}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={`/payments/ledger/${p.residentId}`}
                          >
                            <ReceiptText className="mr-1 h-3.5 w-3.5" />
                            Ledger
                          </Link>
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={`/payments/${p.id}/receipt`}
                          >
                            <Printer className="mr-1 h-3.5 w-3.5" />
                            Receipt
                          </Link>
                          {canWrite && p.status === PaymentStatus.PENDING ? (
                            <>
                              <Button
                                disabled={isPending}
                                onClick={() =>
                                  handleTransition(p.id, "CONFIRMED")
                                }
                                size="sm"
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                Confirm
                              </Button>
                              <Button
                                disabled={isPending}
                                onClick={() => handleTransition(p.id, "FAILED")}
                                size="sm"
                                variant="destructive"
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Fail
                              </Button>
                            </>
                          ) : null}
                          {canWrite && p.status === PaymentStatus.CONFIRMED ? (
                            <Button
                              disabled={isPending}
                              onClick={() => handleTransition(p.id, "REVERSED")}
                              size="sm"
                              variant="outline"
                            >
                              Reverse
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
        description="Payments with a repeated idempotency key safely return the existing transaction without double-posting."
        onClose={() => setPaymentOpen(false)}
        open={paymentOpen}
        title="Record Resident Payment"
      >
        <form action={handleRecordPayment} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pay-resident">Resident</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              id="pay-resident"
              name="residentId"
              onChange={(e) => setSelectedResidentId(e.target.value)}
              required
              value={selectedResidentId}
            >
              {residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.propertyName})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-invoice">Apply to Invoice (Optional)</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue=""
              id="pay-invoice"
              name="invoiceId"
            >
              <option value="">Auto-allocate oldest due invoice(s)</option>
              {residentOpenInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.number} — Due {formatINR(inv.balanceDue)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount">Amount (INR)</Label>
              <Input
                id="pay-amount"
                name="amount"
                placeholder="8500.00"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-method">Method</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue={PaymentMethod.UPI}
                id="pay-method"
                name="method"
              >
                <option value={PaymentMethod.UPI}>UPI</option>
                <option value={PaymentMethod.CASH}>CASH</option>
                <option value={PaymentMethod.BANK}>BANK</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pay-status">Settlement Status</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue={PaymentStatus.CONFIRMED}
                id="pay-status"
                name="status"
              >
                <option value={PaymentStatus.CONFIRMED}>CONFIRMED</option>
                <option value={PaymentStatus.PENDING}>PENDING</option>
                <option value={PaymentStatus.FAILED}>FAILED</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-idem">Idempotency Key</Label>
              <Input
                id="pay-idem"
                name="idempotencyKey"
                onChange={(e) => setIdemKey(e.target.value)}
                required
                value={idemKey}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-note">Reference / Note</Label>
            <Input
              id="pay-note"
              name="note"
              placeholder="UTR # or counter receipt note"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setPaymentOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Recording..." : "Save Payment"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description="Security deposits are tracked as refundable liability separate from rent revenue."
        onClose={() => setDepositOpen(false)}
        open={depositOpen}
        title="Record Security Deposit"
      >
        <form action={handleRecordDeposit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dep-resident">Resident</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={residents[0]?.id}
              id="dep-resident"
              name="residentId"
              required
            >
              {residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.propertyName})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dep-amount">Deposit Amount (INR)</Label>
              <Input
                id="dep-amount"
                name="amount"
                placeholder="10000.00"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-date">Received On</Label>
              <Input
                defaultValue={today}
                id="dep-date"
                name="receivedOn"
                required
                type="date"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setDepositOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Saving..." : "Record Deposit"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
