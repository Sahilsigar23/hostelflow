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
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { getResidentInvoiceForPortal } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "My Invoice | Resident Portal",
};

async function ResidentInvoicePrintContent({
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
    const ctx = await resolveResidentContextForUser(user);
    invoice = await getResidentInvoiceForPortal(ctx, id);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    if (err instanceof ForbiddenError) {
      redirect("/portal");
    }
    throw err;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href="/portal/payments"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Payments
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
          <PrintButton label="Print / Save Invoice" />
        </div>
      </div>

      <Card className="print:border-none print:shadow-none">
        <CardHeader className="border-b pb-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase text-muted-foreground">
                Rent Invoice
              </p>
              <CardTitle className="mt-1 text-xl">{invoice.number}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {invoice.organizationName} &middot; {invoice.propertyName}
              </p>
            </div>
            <Badge>{invoice.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-5 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Billed To</p>
            <p className="font-medium">{invoice.residentName}</p>
            <p className="text-xs text-muted-foreground">
              Cycle: {invoice.periodStart} to {invoice.periodEnd}
            </p>
          </div>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-muted-foreground">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoice.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-2">
                    {line.description}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({line.kind})
                    </span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatINR(line.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1.5 border-t pt-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total</span>
              <span className="tabular-nums">{formatINR(invoice.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paid</span>
              <span className="tabular-nums">
                {formatINR(invoice.paidAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Balance Due</span>
              <span className="tabular-nums">
                {formatINR(invoice.balanceDue)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResidentInvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Preparing invoice...
        </div>
      }
    >
      <ResidentInvoicePrintContent params={params} />
    </Suspense>
  );
}
