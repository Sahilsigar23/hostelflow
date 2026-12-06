import { ArrowLeft } from "lucide-react";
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
import { getScopedPaymentReceipt } from "@/modules/payments/service";

export const metadata: Metadata = {
  title: "Payment Receipt | HostelFlow",
};

async function PaymentReceiptContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let receipt;
  try {
    const ctx = await resolveStaffContextForUser(user, {
      capability: "billing:read",
    });
    receipt = await getScopedPaymentReceipt(ctx, id);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    if (err instanceof ForbiddenError) {
      redirect("/payments");
    }
    throw err;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href="/payments"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Payments
        </Link>
        <PrintButton label="Print / Save Receipt" />
      </div>

      <Card className="print:border-none print:shadow-none">
        <CardHeader className="border-b pb-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Official Payment Receipt
              </p>
              <CardTitle className="mt-1 text-xl">
                {receipt.organizationName}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {receipt.propertyName}
              </p>
            </div>
            <Badge>{receipt.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Received From</p>
              <p className="font-medium">{receipt.residentName}</p>
              <p className="text-xs text-muted-foreground">
                {receipt.residentEmail}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Transaction Info</p>
              <p>Method: {receipt.method}</p>
              <p className="font-mono text-xs text-muted-foreground">
                Key: {receipt.idempotencyKey}
              </p>
              <p className="text-xs text-muted-foreground">
                Date: {(receipt.receivedAt ?? receipt.createdAt).slice(0, 10)}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-muted/40 p-4">
            <p className="text-xs uppercase text-muted-foreground">
              Amount Recorded
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {formatINR(receipt.amount)}
            </p>
            {receipt.note ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Note: {receipt.note}
              </p>
            ) : null}
          </div>

          {receipt.allocations.length > 0 ? (
            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Invoices Settled
              </p>
              <div className="space-y-1.5">
                {receipt.allocations.map((a) => (
                  <div className="flex justify-between" key={a.invoiceNumber}>
                    <span className="font-mono text-xs">{a.invoiceNumber}</span>
                    <span className="font-medium tabular-nums">
                      {formatINR(a.amount)}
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

export default function PaymentReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Preparing receipt...
        </div>
      }
    >
      <PaymentReceiptContent params={params} />
    </Suspense>
  );
}
