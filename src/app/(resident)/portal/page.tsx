import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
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
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { getResidentPortalHome } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Resident Portal | HostelFlow",
};

async function PortalContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  try {
    ctx = await resolveResidentContextForUser(user);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return null;
    }
    throw err;
  }

  const {
    allocation,
    latestInvoices,
    openTicketsCount,
    unreadAlertsCount,
    announcements,
    balance,
  } = await getResidentPortalHome(ctx);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome, {ctx.resident.firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {ctx.property.name} &middot; {ctx.organization.name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/portal/payments"
          >
            Invoices &amp; Ledger
          </Link>
          <Link
            className={buttonVariants({ size: "sm" })}
            href="/portal/complaints"
          >
            Raise Maintenance Ticket
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Current Bed</CardDescription>
            <CardTitle className="text-xl">
              {allocation ? allocation.bed.code : "Unassigned"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {allocation
              ? `${allocation.bed.room.floor.building.name} · Room ${allocation.bed.room.number} (${allocation.bed.room.roomType.name})`
              : "No active bed allocation"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Rent Balance Due</CardDescription>
            <CardTitle className="text-xl">
              {formatINR(balance.rentBalanceDue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Deposit held: {formatINR(balance.depositHeld)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Maintenance Requests</CardDescription>
            <CardTitle className="text-xl">{openTicketsCount} Open</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Agreement: {ctx.resident.agreementStatus}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Inbox Alerts</CardDescription>
            <CardTitle className="text-xl">
              {unreadAlertsCount} Unread
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {latestInvoices[0]
              ? `Latest: ${latestInvoices[0].number} (${latestInvoices[0].status})`
              : "No invoices issued yet"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Property Announcements</CardTitle>
            <CardDescription>
              Latest updates for {ctx.property.name}
            </CardDescription>
          </div>
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/portal/notices"
          >
            View All Notices
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No announcements posted yet.
            </p>
          ) : (
            announcements.map((item) => (
              <div
                className="rounded-lg border border-border bg-background p-3.5"
                key={item.id}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">
                    {item.title}
                  </p>
                  <Badge variant="secondary">Notice</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.body}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PortalPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading portal...</div>
      }
    >
      <PortalContent />
    </Suspense>
  );
}
