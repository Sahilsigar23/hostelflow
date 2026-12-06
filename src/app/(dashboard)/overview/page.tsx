import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OverviewCharts } from "@/components/dashboard/overview-charts";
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
  hasStaffCapability,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getOperationalAnalytics } from "@/modules/reports/service";

export const metadata: Metadata = {
  title: "Overview | HostelFlow",
};

async function OverviewContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  try {
    ctx = await resolveStaffContextForUser(user);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return null;
    }
    throw err;
  }

  const analytics = await getOperationalAnalytics(ctx);
  const canViewReports = hasStaffCapability(ctx.role, "reports:read");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Scoped live metrics for {ctx.organization.name} ({ctx.role})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            Quota: {analytics.totalBeds} / {ctx.organization.bedQuota} beds
          </Badge>
          {canViewReports ? (
            <Link
              className={buttonVariants({ size: "sm", variant: "outline" })}
              href="/reports"
            >
              Reports &amp; CSV Exports
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Scoped Properties</CardDescription>
            <CardTitle className="text-2xl">
              {ctx.allowedProperties.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {ctx.allowedProperties.map((p) => p.name).join(", ") ||
              "No properties assigned"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Physical &amp; Sellable Beds</CardDescription>
            <CardTitle className="text-2xl">{analytics.totalBeds}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.sellableVacantCount} sellable vacant &middot;{" "}
            {analytics.maintenanceCount} maintenance
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active &amp; Reserved Stays</CardDescription>
            <CardTitle className="text-2xl">
              {analytics.occupiedCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.occupiedCount} occupied &middot;{" "}
            {analytics.reservedCount} reserved (from BedAllocation)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Maintenance Tickets</CardDescription>
            <CardTitle className="text-2xl">
              {analytics.openTicketsCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {ctx.role === "MAINTENANCE"
              ? "Assigned to you"
              : "Across your scoped properties"}
          </CardContent>
        </Card>
      </div>

      {analytics.canViewFinance ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Billed Rent</CardDescription>
              <CardTitle className="text-xl">
                {formatINR(analytics.totalBilled)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Confirmed Collections</CardDescription>
              <CardTitle className="text-xl">
                {formatINR(analytics.totalCollected)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Outstanding Dues</CardDescription>
              <CardTitle className="text-xl">
                {formatINR(analytics.totalOutstandingDue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {analytics.openDues.length} open invoice(s)
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Operating Expenses</CardDescription>
              <CardTitle className="text-xl">
                {formatINR(analytics.totalExpenses)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Deposits held separately:{" "}
              {formatINR(analytics.totalSecurityDeposits)}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <OverviewCharts
        canViewFinance={analytics.canViewFinance}
        monthlyCashflow={analytics.monthlyCashflow}
        occupancyByProperty={analytics.occupancyByProperty}
      />

      <Card>
        <CardHeader>
          <CardTitle>Authorized Property Scope</CardTitle>
          <CardDescription>
            Role-based access and server-enforced property boundaries are
            active.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ctx.allowedProperties.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active properties are currently assigned to your account.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {ctx.allowedProperties.map((property) => (
                <div
                  className="rounded-lg border border-border bg-background p-4"
                  key={property.id}
                >
                  <p className="font-medium text-foreground">{property.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {property.addressLine}, {property.city}, {property.state}{" "}
                    {property.postalCode}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Billing day: {property.billingDay} &middot; Notice:{" "}
                    {property.noticePeriodDays} days
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function OverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading overview...</div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
