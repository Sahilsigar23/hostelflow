import {
  AlertCircle,
  BedDouble,
  Building2,
  CheckCircle2,
  IndianRupee,
  ReceiptText,
  TrendingUp,
  Wallet,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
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
  const canViewRooms = hasStaffCapability(ctx.role, "rooms:read");
  const canViewResidents = hasStaffCapability(ctx.role, "residents:read");

  const sellableCapacity =
    analytics.occupiedCount +
    analytics.reservedCount +
    analytics.sellableVacantCount;
  const occupancyPct =
    sellableCapacity > 0
      ? Math.round((analytics.occupiedCount / sellableCapacity) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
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
          {canViewRooms ? (
            <Link
              className={buttonVariants({ size: "sm", variant: "outline" })}
              href="/rooms"
            >
              Rooms &amp; Beds
            </Link>
          ) : null}
          {canViewResidents ? (
            <Link
              className={buttonVariants({ size: "sm", variant: "outline" })}
              href="/residents"
            >
              Residents
            </Link>
          ) : null}
          {canViewReports ? (
            <Link className={buttonVariants({ size: "sm" })} href="/reports">
              Reports &amp; CSV Exports
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <div>
              <CardDescription>Scoped Properties</CardDescription>
              <CardTitle className="mt-1 text-2xl tabular-nums">
                {ctx.allowedProperties.length}
              </CardTitle>
            </div>
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-4" />
            </span>
          </CardHeader>
          <CardContent className="truncate text-xs text-muted-foreground">
            {ctx.allowedProperties.map((p) => p.name).join(", ") ||
              "No properties assigned"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <div>
              <CardDescription>Physical &amp; Sellable Beds</CardDescription>
              <CardTitle className="mt-1 text-2xl tabular-nums">
                {analytics.totalBeds}
              </CardTitle>
            </div>
            <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700">
              <BedDouble className="size-4" />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.sellableVacantCount} sellable vacant &middot;{" "}
            {analytics.maintenanceCount} maintenance
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <div>
              <CardDescription>Active &amp; Reserved Stays</CardDescription>
              <CardTitle className="mt-1 text-2xl tabular-nums">
                {analytics.occupiedCount}{" "}
                <span className="text-xs font-medium text-muted-foreground">
                  ({occupancyPct}%)
                </span>
              </CardTitle>
            </div>
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CheckCircle2 className="size-4" />
            </span>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.min(100, occupancyPct)}%` }}
              />
            </div>
            <p>
              {analytics.occupiedCount} occupied &middot;{" "}
              {analytics.reservedCount} reserved (from BedAllocation)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <div>
              <CardDescription>Open Maintenance Tickets</CardDescription>
              <CardTitle className="mt-1 text-2xl tabular-nums">
                {analytics.openTicketsCount}
              </CardTitle>
            </div>
            <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700">
              <Wrench className="size-4" />
            </span>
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
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardDescription>Total Billed Rent</CardDescription>
                <CardTitle className="mt-1 text-xl tabular-nums">
                  {formatINR(analytics.totalBilled)}
                </CardTitle>
              </div>
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <ReceiptText className="size-4" />
              </span>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardDescription>Confirmed Collections</CardDescription>
                <CardTitle className="mt-1 text-xl text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatINR(analytics.totalCollected)}
                </CardTitle>
              </div>
              <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700">
                <TrendingUp className="size-4" />
              </span>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardDescription>Outstanding Dues</CardDescription>
                <CardTitle className="mt-1 text-xl tabular-nums">
                  {formatINR(analytics.totalOutstandingDue)}
                </CardTitle>
              </div>
              <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700">
                <AlertCircle className="size-4" />
              </span>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {analytics.openDues.length} open invoice(s)
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardDescription>Operating Expenses</CardDescription>
                <CardTitle className="mt-1 text-xl tabular-nums">
                  {formatINR(analytics.totalExpenses)}
                </CardTitle>
              </div>
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Wallet className="size-4" />
              </span>
            </CardHeader>
            <CardContent className="flex items-center gap-1 text-xs text-muted-foreground">
              <IndianRupee className="size-3 shrink-0" />
              <span>
                Deposits escrowed: {formatINR(analytics.totalSecurityDeposits)}
              </span>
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
            <div className="grid gap-4 sm:grid-cols-2">
              {ctx.allowedProperties.map((property, index) => (
                <div
                  className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs transition-all hover:border-primary/35"
                  key={property.id}
                >
                  <Image
                    alt={property.name}
                    className="h-32 w-full object-cover"
                    height={260}
                    src={
                      index % 2 === 0
                        ? "/images/courtyard-reception.jpg"
                        : "/images/hero-hostel.jpg"
                    }
                    width={640}
                  />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-foreground">
                        {property.name}
                      </p>
                      <Badge variant="outline">Day {property.billingDay}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {property.addressLine}, {property.city}, {property.state}{" "}
                      {property.postalCode}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Billing day: {property.billingDay} &middot; Notice:{" "}
                      {property.noticePeriodDays} days
                    </p>
                  </div>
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
