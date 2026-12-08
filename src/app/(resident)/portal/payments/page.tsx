import { Download, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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
  getAuthenticatedUser,
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { getResidentPaymentsAndLedger } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Payments & Invoices | Resident Portal",
};

async function PortalPaymentsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let data;
  try {
    const ctx = await resolveResidentContextForUser(user);
    data = await getResidentPaymentsAndLedger(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      redirect("/login");
    }
    throw err;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          My Invoices, Payments &amp; Ledger
        </h1>
        <p className="text-sm text-muted-foreground">
          Review monthly rent invoices, download printable receipts, and verify
          your refundable security deposit balance.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Rent Balance Due</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(data.summary.rentBalanceDue)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Security Deposit Held</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(data.depositAmount)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Refundable Deposit Balance</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(data.summary.refundableDepositBalance)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monthly Rent Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          {data.invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No invoices issued yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-4">Invoice #</th>
                    <th className="py-2 pr-4">Period</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4 text-right">Total</th>
                    <th className="py-2 pr-4 text-right">Due</th>
                    <th className="py-2 text-right">Copy</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-4 font-mono text-xs font-medium">
                        {inv.number}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {inv.periodStart} to {inv.periodEnd}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{inv.status}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">
                        {formatINR(inv.total)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-medium tabular-nums">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={`/portal/payments/invoices/${inv.id}`}
                          >
                            <Printer className="mr-1 h-3.5 w-3.5" />
                            View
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Payment History &amp; Receipts
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No payments recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Applied Invoices</th>
                    <th className="py-2 pr-4 text-right">Amount</th>
                    <th className="py-2 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {p.receivedAt}
                      </td>
                      <td className="py-2.5 pr-4">{p.method}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{p.status}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {p.invoiceNumbers.length > 0
                          ? p.invoiceNumbers.join(", ")
                          : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-medium tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <Link
                          className={buttonVariants({
                            size: "sm",
                            variant: "outline",
                          })}
                          href={`/portal/payments/receipts/${p.id}`}
                        >
                          <Printer className="mr-1 h-3.5 w-3.5" />
                          Receipt
                        </Link>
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
          <CardTitle className="text-base">Statement of Account</CardTitle>
          <CardDescription>
            Append-only history of charges, payments, deposits, and refunds.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.ledgerEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No ledger entries yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Memo</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.ledgerEntries.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2 pr-4 text-xs text-muted-foreground">
                        {e.createdAt}
                      </td>
                      <td className="py-2 pr-4">
                        <Badge variant="outline">{e.type}</Badge>
                      </td>
                      <td className="py-2 pr-4 text-muted-foreground">
                        {e.memo}
                      </td>
                      <td className="py-2 text-right font-medium tabular-nums">
                        {formatINR(e.amount)}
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

export default function PortalPaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading payments and ledger...
        </div>
      }
    >
      <PortalPaymentsContent />
    </Suspense>
  );
}
