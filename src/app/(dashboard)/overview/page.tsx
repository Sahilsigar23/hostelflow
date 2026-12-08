import type { Metadata } from "next";
import {
  BedDouble,
  Building2,
  CircleDollarSign,
  Receipt,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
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
      <section
        className="relative isolate overflow-hidden rounded-3xl bg-cover bg-center p-6 text-white shadow-xl shadow-primary/10 sm:p-8"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(28, 27, 57, .97) 0%, rgba(39, 36, 76, .9) 54%, rgba(39, 36, 76, .42) 100%), url('/images/courtyard-reception.jpg')",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-28 size-80 rounded-full border-[38px] border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-36 size-48 rounded-full bg-amber-300/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-200">
              <span className="size-1.5 rounded-full bg-amber-300" />
              HostelFlow · Operations
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Your hostel, at a glance.
            </h1>
            <p className="mt-2 text-sm leading-6 text-white/70 sm:text-base">
              Scoped live metrics for {ctx.organization.name} ({ctx.role}). Keep
              your properties, people, and daily operations in sync.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Badge className="border-white/15 bg-white/10 text-white hover:bg-white/10">
              Quota: {analytics.totalBeds} / {ctx.organization.bedQuota} beds
            </Badge>
            {canViewReports ? (
              <Link
                className={buttonVariants({
                  size: "sm",
                  className:
                    "border-white/20 bg-white text-slate-900 hover:bg-white/90",
                })}
                href="/reports"
              >
                <Receipt className="size-4" />
                Reports &amp; CSV Exports
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-start justify-between pb-3">
            <div className="space-y-1.5">
              <CardDescription>Scoped Properties</CardDescription>
              <CardTitle className="text-3xl tracking-tight">
                {ctx.allowedProperties.length}
              </CardTitle>
            </div>
            <span className="flex size-10 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-700">
              <Building2 className="size-5" />
            </span>
          </CardHeader>
          <CardContent className="truncate text-xs text-muted-foreground">
            {ctx.allowedProperties.map((p) => p.name).join(", ") ||
              "No properties assigned"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between pb-3">
            <div className="space-y-1.5">
              <CardDescription>Physical &amp; Sellable Beds</CardDescription>
              <CardTitle className="text-3xl tracking-tight">
                {analytics.totalBeds}
              </CardTitle>
            </div>
            <span className="flex size-10 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-700">
              <BedDouble className="size-5" />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.sellableVacantCount} sellable vacant &middot;{" "}
            {analytics.maintenanceCount} maintenance
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between pb-3">
            <div className="space-y-1.5">
              <CardDescription>Active &amp; Reserved Stays</CardDescription>
              <CardTitle className="text-3xl tracking-tight">
                {analytics.occupiedCount}
              </CardTitle>
            </div>
            <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700">
              <Users className="size-5" />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.occupiedCount} occupied &middot;{" "}
            {analytics.reservedCount} reserved (from BedAllocation)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between pb-3">
            <div className="space-y-1.5">
              <CardDescription>Open Maintenance Tickets</CardDescription>
              <CardTitle className="text-3xl tracking-tight">
                {analytics.openTicketsCount}
              </CardTitle>
            </div>
            <span className="flex size-10 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-800">
              <Wrench className="size-5" />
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
            <CardHeader className="flex-row items-start justify-between pb-3">
              <div className="space-y-1.5">
                <CardDescription>Total Billed Rent</CardDescription>
                <CardTitle className="text-xl tracking-tight">
                  {formatINR(analytics.totalBilled)}
                </CardTitle>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-700">
                <Receipt className="size-4" />
              </span>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex-row items-start justify-between pb-3">
              <div className="space-y-1.5">
                <CardDescription>Confirmed Collections</CardDescription>
                <CardTitle className="text-xl tracking-tight">
                  {formatINR(analytics.totalCollected)}
                </CardTitle>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
                <CircleDollarSign className="size-4" />
              </span>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex-row items-start justify-between pb-3">
              <div className="space-y-1.5">
                <CardDescription>Outstanding Dues</CardDescription>
                <CardTitle className="text-xl tracking-tight">
                  {formatINR(analytics.totalOutstandingDue)}
                </CardTitle>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-orange-500/10 text-orange-700">
                <Wallet className="size-4" />
              </span>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {analytics.openDues.length} open invoice(s)
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-start justify-between pb-3">
              <div className="space-y-1.5">
                <CardDescription>Operating Expenses</CardDescription>
                <CardTitle className="text-xl tracking-tight">
                  {formatINR(analytics.totalExpenses)}
                </CardTitle>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-700">
                <CircleDollarSign className="size-4" />
              </span>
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
