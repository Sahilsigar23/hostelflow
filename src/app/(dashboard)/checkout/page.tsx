import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CheckoutView } from "@/components/finance/checkout-view";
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
import { listScopedCheckouts } from "@/modules/checkout/service";

export const metadata: Metadata = {
  title: "Checkout & Deposits | HostelFlow",
};

async function CheckoutContent() {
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
    data = await listScopedCheckouts(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Checkout access required</CardTitle>
            <CardDescription>
              You do not have permission to view resident checkouts or deposit
              settlements.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <CheckoutView
      canApprove={hasStaffCapability(ctx.role, "checkout:approve")}
      canRequest={hasStaffCapability(ctx.role, "checkout:request")}
      checkouts={data.checkouts}
      eligibleResidents={data.eligibleResidents}
    />
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading checkout settlements...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
