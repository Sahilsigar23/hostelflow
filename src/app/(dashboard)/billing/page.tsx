import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BillingView } from "@/components/finance/billing-view";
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
import { listScopedInvoices } from "@/modules/billing/service";

export const metadata: Metadata = {
  title: "Billing & Invoices | HostelFlow",
};

async function BillingContent() {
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
    data = await listScopedInvoices(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Billing access required</CardTitle>
            <CardDescription>
              You do not have permission to view billing or invoices.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <BillingView
      canWrite={hasStaffCapability(ctx.role, "billing:write")}
      invoices={data.invoices}
      properties={data.properties}
    />
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading invoices...</div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
