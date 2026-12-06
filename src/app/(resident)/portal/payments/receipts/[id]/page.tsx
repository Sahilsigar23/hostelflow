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
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { getResidentPaymentReceiptForPortal } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "My Payment Receipt | Resident Portal",
};

async function ResidentReceiptPrintContent({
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
    const ctx = await resolveResidentContextForUser(user);
    receipt = await getResidentPaymentReceiptForPortal(ctx, id);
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
        <PrintButton label="Print / Save Receipt" />
      </div>

      <Card className="print:border-none print:shadow-none">
        <CardHeader className="border-b pb-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase text-muted-foreground">
                Payment Receipt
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
        <CardContent className="space-y-4 pt-5 text-sm">
          <div className="flex justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Resident</p>
              <p className="font-medium">{receipt.residentName}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Method / Date</p>
              <p>
                {receipt.method} &middot; {receipt.date}
              </p>
            </div>
          </div>

          <div className="rounded-md bg-muted/40 p-4">
            <p className="text-xs uppercase text-muted-foreground">Amount</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {formatINR(receipt.amount)}
            </p>
            {receipt.note ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {receipt.note}
              </p>
            ) : null}
          </div>

          {receipt.allocations.length > 0 ? (
            <div className="space-y-1 border-t pt-3">
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Applied Invoices
              </p>
              {receipt.allocations.map((a) => (
                <div className="flex justify-between" key={a.invoiceNumber}>
                  <span className="font-mono text-xs">{a.invoiceNumber}</span>
                  <span className="tabular-nums">{formatINR(a.amount)}</span>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResidentReceiptPrintPage({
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
      <ResidentReceiptPrintContent params={params} />
    </Suspense>
  );
}
