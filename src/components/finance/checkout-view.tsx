"use client";

import { CheckoutStatus, ResidentStatus } from "@prisma/client";
import {
  CheckCircle2,
  DoorOpen,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  addDepositDeductionAction,
  approveCheckoutSettlementAction,
  initiateCheckoutNoticeAction,
  settleCheckoutAndRefundAction,
} from "@/app/actions/checkout";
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

export interface CheckoutResidentOption {
  id: string;
  name: string;
  propertyName: string;
  noticePeriodDays: number;
  depositAmount: string;
  status: ResidentStatus;
}

export interface CheckoutRowItem {
  id: string;
  residentId: string;
  residentName: string;
  residentStatus: ResidentStatus;
  propertyName: string;
  noticeDate: string;
  departureDate: string;
  status: CheckoutStatus;
  requestedByName: string | null;
  approvedByName: string | null;
  canCurrentUserApprove: boolean;
  isCreatorBlocked: boolean;
  depositTotal: string;
  deductionsTotal: string;
  unpaidDuesTotal: string;
  unpaidDuesNetted: string;
  refundsTotal: string;
  refundableBalance: string;
  deductions: Array<{
    id: string;
    amount: string;
    reason: string;
    createdByName: string | null;
  }>;
  refunds: Array<{
    id: string;
    amount: string;
    status: string;
    idempotencyKey: string;
  }>;
}

const STATUS_BADGE: Record<
  CheckoutStatus,
  "warning" | "success" | "outline" | "secondary"
> = {
  NOTICE: "warning",
  INSPECTION: "secondary",
  APPROVED: "secondary",
  REFUNDED: "success",
  CLOSED: "success",
};

interface CheckoutViewProps {
  canRequest: boolean;
  canApprove: boolean;
  eligibleResidents: CheckoutResidentOption[];
  checkouts: CheckoutRowItem[];
}

function makeRefundKey(checkoutId: string) {
  return `refund-${checkoutId}-${Date.now()}`;
}

export function CheckoutView({
  canRequest,
  canApprove,
  eligibleResidents,
  checkouts,
}: CheckoutViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});

  const [noticeOpen, setNoticeOpen] = useState(false);
  const [deductionTarget, setDeductionTarget] =
    useState<CheckoutRowItem | null>(null);
  const [settleTarget, setSettleTarget] = useState<CheckoutRowItem | null>(
    null,
  );
  const [settleKey, setSettleKey] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  const summary = useMemo(() => {
    let noticeCount = 0;
    let settledCount = 0;
    let totalRefundable = 0;
    for (const c of checkouts) {
      if (
        c.status === CheckoutStatus.NOTICE ||
        c.status === CheckoutStatus.INSPECTION ||
        c.status === CheckoutStatus.APPROVED
      ) {
        noticeCount += 1;
        totalRefundable += Number(c.refundableBalance);
      } else if (
        c.status === CheckoutStatus.CLOSED ||
        c.status === CheckoutStatus.REFUNDED
      ) {
        settledCount += 1;
      }
    }
    return {
      noticeCount,
      settledCount,
      totalRefundable: totalRefundable.toFixed(2),
    };
  }, [checkouts]);

  function openSettleModal(checkout: CheckoutRowItem) {
    setSettleTarget(checkout);
    setSettleKey(makeRefundKey(checkout.id));
  }

  function handleInitiateNotice(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await initiateCheckoutNoticeAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setNoticeOpen(false);
        router.refresh();
      }
    });
  }

  function handleAddDeduction(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await addDepositDeductionAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setDeductionTarget(null);
        router.refresh();
      }
    });
  }

  function handleApprove(checkoutId: string) {
    setFeedback({});
    startTransition(async () => {
      const res = await approveCheckoutSettlementAction(checkoutId);
      setFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  function handleSettle(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await settleCheckoutAndRefundAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setSettleTarget(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Checkout &amp; Security Deposits
          </h1>
          <p className="text-sm text-muted-foreground">
            Maker-checker move-out workflow with unpaid dues netting, capped
            refunds, and atomic bed release on exit.
          </p>
        </div>

        {canRequest && eligibleResidents.length > 0 ? (
          <Button onClick={() => setNoticeOpen(true)} size="sm">
            <PlusCircle className="mr-2 h-4 w-4" />
            Initiate Checkout Notice
          </Button>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Checkout Queue</CardDescription>
            <CardTitle className="text-2xl">{summary.noticeCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Settled Checkouts</CardDescription>
            <CardTitle className="text-2xl">{summary.settledCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Refundable Liability</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(summary.totalRefundable)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Checkout &amp; Deposit Queue
          </CardTitle>
          <CardDescription>
            Settlement requires approval by a different authorized staff member
            than the requester or deduction creators. Unpaid resident dues are
            automatically netted against the security deposit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {checkouts.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No checkout notices recorded yet.
            </div>
          ) : (
            <div className="space-y-4">
              {checkouts.map((c) => {
                const isInspectable =
                  c.status === CheckoutStatus.NOTICE ||
                  c.status === CheckoutStatus.INSPECTION;
                const isApproved = c.status === CheckoutStatus.APPROVED;
                const isRefundedPendingExit =
                  c.status === CheckoutStatus.REFUNDED;

                return (
                  <div className="rounded-lg border p-4" key={c.id}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            className="font-semibold hover:underline"
                            href={`/residents/${c.residentId}`}
                          >
                            {c.residentName}
                          </Link>
                          <Badge variant={STATUS_BADGE[c.status]}>
                            {c.status}
                          </Badge>
                          <Badge variant="outline">
                            Resident: {c.residentStatus}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {c.propertyName} &middot; Notice {c.noticeDate}{" "}
                          &middot; Expected departure {c.departureDate}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {c.requestedByName
                            ? `Requested by ${c.requestedByName}`
                            : "Requester not recorded"}
                          {c.approvedByName
                            ? ` · Approved by ${c.approvedByName}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          className={buttonVariants({
                            size: "sm",
                            variant: "outline",
                          })}
                          href={`/payments/ledger/${c.residentId}`}
                        >
                          View Ledger
                        </Link>
                        {canRequest && isInspectable ? (
                          <Button
                            onClick={() => setDeductionTarget(c)}
                            size="sm"
                            variant="outline"
                          >
                            <MinusCircle className="mr-1.5 h-3.5 w-3.5" />
                            Add Deduction
                          </Button>
                        ) : null}
                        {canApprove && isInspectable ? (
                          <Button
                            disabled={isPending || !c.canCurrentUserApprove}
                            onClick={() => handleApprove(c.id)}
                            size="sm"
                            title={
                              c.isCreatorBlocked
                                ? "A different staff member must approve"
                                : undefined
                            }
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            {c.isCreatorBlocked
                              ? "Peer Approval Required"
                              : "Approve Settlement"}
                          </Button>
                        ) : null}
                        {canApprove && (isApproved || isRefundedPendingExit) ? (
                          <Button
                            disabled={isPending || !c.canCurrentUserApprove}
                            onClick={() => openSettleModal(c)}
                            size="sm"
                          >
                            <DoorOpen className="mr-1.5 h-3.5 w-3.5" />
                            {isRefundedPendingExit
                              ? "Confirm Physical Exit"
                              : "Settle & Refund"}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 rounded-md bg-muted/40 p-3 text-sm sm:grid-cols-5">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Deposit Held
                        </p>
                        <p className="font-medium tabular-nums">
                          {formatINR(c.depositTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Deductions
                        </p>
                        <p className="font-medium tabular-nums">
                          {formatINR(c.deductionsTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Unpaid Dues
                        </p>
                        <p className="font-medium tabular-nums">
                          {formatINR(
                            c.status === CheckoutStatus.CLOSED ||
                              c.status === CheckoutStatus.REFUNDED
                              ? c.unpaidDuesNetted
                              : c.unpaidDuesTotal,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Refunds Issued
                        </p>
                        <p className="font-medium tabular-nums">
                          {formatINR(c.refundsTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Net Refundable Cap
                        </p>
                        <p className="font-semibold tabular-nums">
                          {formatINR(c.refundableBalance)}
                        </p>
                      </div>
                    </div>

                    {c.deductions.length > 0 ? (
                      <div className="mt-3 space-y-1 text-xs">
                        <p className="font-medium text-muted-foreground">
                          Itemized Deductions:
                        </p>
                        {c.deductions.map((d) => (
                          <div
                            className="flex justify-between text-muted-foreground"
                            key={d.id}
                          >
                            <span>
                              {d.reason}
                              {d.createdByName
                                ? ` (by ${d.createdByName})`
                                : ""}
                            </span>
                            <span className="tabular-nums">
                              &minus; {formatINR(d.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        description="Moves resident to NOTICE status and sets expected departure based on the property's notice period."
        onClose={() => setNoticeOpen(false)}
        open={noticeOpen}
        title="Initiate Checkout Notice"
      >
        <form action={handleInitiateNotice} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="co-resident">Resident</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={eligibleResidents[0]?.id}
              id="co-resident"
              name="residentId"
              required
            >
              {eligibleResidents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.propertyName} — Deposit{" "}
                  {formatINR(r.depositAmount)})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="co-date">Notice Date</Label>
            <Input
              defaultValue={today}
              id="co-date"
              name="noticeDate"
              required
              type="date"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setNoticeOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Saving..." : "Start Checkout Notice"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description={
          deductionTarget
            ? `Record an itemized deduction against ${deductionTarget.residentName}'s security deposit.`
            : undefined
        }
        onClose={() => setDeductionTarget(null)}
        open={Boolean(deductionTarget)}
        title="Add Deposit Deduction"
      >
        {deductionTarget ? (
          <form action={handleAddDeduction} className="space-y-4">
            <input name="checkoutId" type="hidden" value={deductionTarget.id} />
            <div className="space-y-1.5">
              <Label htmlFor="ded-reason">Reason</Label>
              <Input
                id="ded-reason"
                name="reason"
                placeholder="Room deep cleaning / key replacement"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ded-amount">Amount (INR)</Label>
              <Input
                id="ded-amount"
                name="amount"
                placeholder="750.00"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                onClick={() => setDeductionTarget(null)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={isPending} type="submit">
                {isPending ? "Adding..." : "Add Deduction"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        description={
          settleTarget
            ? `Settle ${settleTarget.residentName}'s approved checkout. Net refundable balance after dues is ${formatINR(settleTarget.refundableBalance)}.`
            : undefined
        }
        onClose={() => setSettleTarget(null)}
        open={Boolean(settleTarget)}
        title="Settle Checkout &amp; Issue Refund"
      >
        {settleTarget ? (
          <form action={handleSettle} className="space-y-4">
            <input name="checkoutId" type="hidden" value={settleTarget.id} />
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  Net Refundable Cap:{" "}
                  {formatINR(settleTarget.refundableBalance)}
                </span>
              </div>
              <p className="mt-1">
                Unpaid dues ({formatINR(settleTarget.unpaidDuesTotal)}) are
                netted against the security deposit atomically. Refunds
                exceeding the net refundable balance are rejected by the server.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="settle-refund">Refund Amount (INR)</Label>
              <Input
                defaultValue={
                  settleTarget.status === CheckoutStatus.REFUNDED
                    ? "0.00"
                    : settleTarget.refundableBalance
                }
                id="settle-refund"
                name="refundAmount"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="settle-idem">Idempotency Key</Label>
              <Input
                id="settle-idem"
                name="idempotencyKey"
                onChange={(e) => setSettleKey(e.target.value)}
                required
                value={settleKey}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                className="h-4 w-4 rounded border-input"
                defaultChecked
                name="confirmPhysicalExit"
                type="checkbox"
              />
              <span>Confirm physical exit &amp; release allocated bed</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                onClick={() => setSettleTarget(null)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={isPending} type="submit">
                {isPending ? "Settling..." : "Confirm Settlement & Refund"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}
