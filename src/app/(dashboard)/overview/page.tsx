import {
  AllocationStatus,
  BedStatus,
  StaffRole,
  TicketStatus,
} from "@prisma/client";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";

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
  const propertyIds = ctx.allowedPropertyIds;

  const [beds, activeAllocations, openTickets] = await Promise.all([
    db.bed.findMany({
      where: {
        propertyId: { in: propertyIds },
        archivedAt: null,
        property: { archivedAt: null },
      },
      select: {
        id: true,
        status: true,
        propertyId: true,
      },
    }),
    db.bedAllocation.findMany({
      where: {
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        bed: {
          propertyId: { in: propertyIds },
          archivedAt: null,
        },
      },
      select: {
        bedId: true,
        status: true,
      },
    }),
    db.ticket.count({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: propertyIds },
        ...(ctx.role === StaffRole.MAINTENANCE
          ? { assigneeId: ctx.user.id }
          : {}),
        status: {
          in: [
            TicketStatus.OPEN,
            TicketStatus.ASSIGNED,
            TicketStatus.IN_PROGRESS,
            TicketStatus.REOPENED,
          ],
        },
      },
    }),
  ]);

  const allocatedBedIds = new Set(activeAllocations.map((a) => a.bedId));
  const occupiedCount = activeAllocations.filter(
    (a) => a.status === AllocationStatus.ACTIVE,
  ).length;
  const reservedCount = activeAllocations.filter(
    (a) => a.status === AllocationStatus.RESERVED,
  ).length;
  const maintenanceCount = beds.filter(
    (b) => b.status === BedStatus.MAINTENANCE,
  ).length;
  const sellableVacantCount = beds.filter(
    (b) => b.status !== BedStatus.MAINTENANCE && !allocatedBedIds.has(b.id),
  ).length;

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
        <Badge variant="outline">
          Quota: {beds.length} / {ctx.organization.bedQuota} beds
        </Badge>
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
            <CardDescription>Physical & Sellable Beds</CardDescription>
            <CardTitle className="text-2xl">{beds.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {sellableVacantCount} sellable vacant · {maintenanceCount}{" "}
            maintenance
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active & Reserved Stays</CardDescription>
            <CardTitle className="text-2xl">{occupiedCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {occupiedCount} occupied · {reservedCount} reserved (from
            BedAllocation)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Maintenance Tickets</CardDescription>
            <CardTitle className="text-2xl">{openTickets}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {ctx.role === StaffRole.MAINTENANCE
              ? "Assigned to you"
              : "Across your scoped properties"}
          </CardContent>
        </Card>
      </div>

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
                  key={property.id}
                  className="rounded-lg border border-border bg-background p-4"
                >
                  <p className="font-medium text-foreground">{property.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {property.addressLine}, {property.city}, {property.state}{" "}
                    {property.postalCode}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Billing day: {property.billingDay} · Notice:{" "}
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
