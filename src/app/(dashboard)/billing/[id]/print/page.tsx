import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/finance/print-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getScopedInvoiceDetail } from "@/modules/billing/service";

export const metadata: Metadata = {
  title: "Printable Invoice | HostelFlow",
};

async function PrintableInvoiceContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let invoice;
  try {
    const ctx = await resolveStaffContextForUser(user, {
      capability: "billing:read",
    });
    invoice = await getScopedInvoiceDetail(ctx, id);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    if (err instanceof ForbiddenError) {
      redirect("/billing");
    }
    throw err;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href="/billing"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Billing
        </Link>
        <div className="flex items-center gap-2">
          <a
            className={buttonVariants({ size: "sm", variant: "outline" })}
            download
            href={`/api/invoices/${invoice.id}/pdf`}
          >
            <Download className="mr-2 h-4 w-4" />
            Download PDF
          </a>
          <PrintButton label="Print / Save PDF" />
        </div>
      </div>

      <Card className="print:border-none print:shadow-none">
        <CardHeader className="border-b pb-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Tax / Rent Invoice
              </p>
              <CardTitle className="mt-1 text-2xl">{invoice.number}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                {invoice.organizationName} &middot; {invoice.propertyName}
              </p>
              <p className="text-xs text-muted-foreground">
                {invoice.propertyAddress}
              </p>
            </div>
            <div className="text-right">
              <Badge>{invoice.status}</Badge>
              <p className="mt-2 text-xs text-muted-foreground">
                Billing Period: {invoice.periodStart} to {invoice.periodEnd}
              </p>
              {invoice.dueDate ? (
                <p className="text-xs text-muted-foreground">
                  Due Date: {invoice.dueDate}
                </p>
              ) : null}
              {invoice.issuedAt ? (
                <p className="text-xs text-muted-foreground">
                  Issued: {invoice.issuedAt.slice(0, 10)}
                </p>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          <div className="rounded-md bg-muted/40 p-4 text-sm">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Billed To
            </p>
            <p className="mt-1 font-medium">{invoice.residentName}</p>
            <p className="text-muted-foreground">
              {invoice.residentEmail} &middot; {invoice.residentPhone}
            </p>
          </div>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-muted-foreground">
                <th className="py-2">Description</th>
                <th className="py-2">Category</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoice.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-2.5">{line.description}</td>
                  <td className="py-2.5 text-xs text-muted-foreground">
                    {line.kind}
                  </td>
                  <td className="py-2.5 text-right font-medium tabular-nums">
                    {formatINR(line.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="ml-auto max-w-xs space-y-2 border-t pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Billed</span>
              <span className="font-medium tabular-nums">
                {formatINR(invoice.total)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Confirmed Payments</span>
              <span className="tabular-nums">
                {formatINR(invoice.paidAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <span>Balance Due</span>
              <span className="tabular-nums">
                {formatINR(invoice.balanceDue)}
              </span>
            </div>
          </div>

          {invoice.payments.length > 0 ? (
            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Applied Payments
              </p>
              <div className="space-y-1 text-xs text-muted-foreground">
                {invoice.payments.map((p) => (
                  <div className="flex justify-between" key={p.id}>
                    <span>
                      {p.method} &middot;{" "}
                      {p.receivedAt ? p.receivedAt.slice(0, 10) : "Recorded"}
                    </span>
                    <span className="tabular-nums">
                      {formatINR(p.amountAllocated)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PrintableInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Preparing printable invoice...
        </div>
      }
    >
      <PrintableInvoiceContent params={params} />
    </Suspense>
  );
}
