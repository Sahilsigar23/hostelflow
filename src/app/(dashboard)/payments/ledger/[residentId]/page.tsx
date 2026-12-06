import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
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
import {
  ForbiddenError,
  NotFoundError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getResidentLedgerForStaff } from "@/modules/ledger/service";

export const metadata: Metadata = {
  title: "Resident Financial Ledger | HostelFlow",
};

async function ResidentLedgerContent({
  params,
}: {
  params: Promise<{ residentId: string }>;
}) {
  const { residentId } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let data;
  try {
    const ctx = await resolveStaffContextForUser(user, {
      capability: "billing:read",
    });
    data = await getResidentLedgerForStaff(ctx, residentId);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    if (err instanceof ForbiddenError) {
      redirect("/payments");
    }
    throw err;
  }

  const { resident, summary, entries } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            href="/payments"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to payments</span>
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {resident.name} — Financial Ledger
          </h1>
          <p className="text-sm text-muted-foreground">
            {resident.propertyName} &middot; {resident.email}
          </p>
        </div>

        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={`/residents/${resident.id}`}
        >
          Open Resident Profile
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Rent Balance Due</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(summary.rentBalanceDue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Charges {formatINR(summary.chargesTotal)} &minus; Payments{" "}
            {formatINR(summary.paymentsTotal)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Security Deposit Held (Liability)</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(summary.depositHeld)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tracked separately from rent revenue
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Refundable Deposit Balance</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(summary.refundableDepositBalance)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Deductions {formatINR(summary.depositDeductions)} &middot; Refunds{" "}
            {formatINR(summary.refundsIssued)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unallocated Payment Credit</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(summary.unallocatedPaymentCredit)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Adjustments net: {formatINR(summary.adjustmentsTotal)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Append-Only Ledger Entries
          </CardTitle>
          <CardDescription>
            Every rent charge, confirmed payment, adjustment, deposit,
            deduction, and refund is permanently recorded in sequence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No financial ledger entries recorded for this resident yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Entry Type</th>
                    <th className="py-2.5 pr-4">Reference</th>
                    <th className="py-2.5 pr-4">Memo</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {entry.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{entry.type}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {entry.invoiceNumber ?? entry.paymentMethod ?? "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {entry.memo ?? "—"}
                      </td>
                      <td className="py-2.5 text-right font-medium tabular-nums">
                        {formatINR(entry.amount)}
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
  );
}

export default function ResidentLedgerPage({
  params,
}: {
  params: Promise<{ residentId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading resident ledger...
        </div>
      }
    >
      <ResidentLedgerContent params={params} />
    </Suspense>
  );
}
