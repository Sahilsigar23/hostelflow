import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PaymentsView } from "@/components/finance/payments-view";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  hasStaffCapability,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { listScopedPayments } from "@/modules/payments/service";

export const metadata: Metadata = {
  title: "Payments & Ledger | HostelFlow",
};

async function PaymentsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let data;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "billing:read",
    });
    data = await listScopedPayments(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Payment access required</CardTitle>
            <CardDescription>
              You do not have permission to view payments or resident ledgers.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <PaymentsView
      canWrite={hasStaffCapability(ctx.role, "payments:write")}
      openInvoices={data.openInvoices}
      payments={data.payments}
      residents={data.residents}
    />
  );
}

export default function PaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading payments...</div>
      }
    >
      <PaymentsContent />
    </Suspense>
  );
}
