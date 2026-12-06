import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ReportsView } from "@/components/reports/reports-view";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getOperationalAnalytics } from "@/modules/reports/service";

export const metadata: Metadata = {
  title: "Reports & Exports | HostelFlow",
};

async function ReportsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let analytics;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "reports:read",
    });
    analytics = await getOperationalAnalytics(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Reports access required</CardTitle>
            <CardDescription>
              You do not have permission to access operational reports or CSV
              exports.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <ReportsView
      expenseByCategory={analytics.expenseByCategory}
      occupancyByProperty={analytics.occupancyByProperty}
      openDues={analytics.openDues}
      properties={ctx.allowedProperties.map((p) => ({
        id: p.id,
        name: p.name,
      }))}
      totalBilled={analytics.totalBilled}
      totalCollected={analytics.totalCollected}
      totalExpenses={analytics.totalExpenses}
      totalOutstandingDue={analytics.totalOutstandingDue}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Generating reports...
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}
