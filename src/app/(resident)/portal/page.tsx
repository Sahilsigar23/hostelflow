import { AllocationStatus } from "@prisma/client";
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
  resolveResidentContextForUser,
} from "@/lib/permissions";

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

  const [allocation, latestInvoices, openTickets, announcements] =
    await Promise.all([
      db.bedAllocation.findFirst({
        where: {
          residentId: ctx.resident.id,
          status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
        },
        include: {
          bed: {
            include: {
              room: {
                include: {
                  floor: { include: { building: true } },
                  roomType: true,
                },
              },
            },
          },
        },
      }),
      db.invoice.findMany({
        where: { residentId: ctx.resident.id },
        orderBy: { periodStart: "desc" },
        take: 3,
      }),
      db.ticket.count({
        where: {
          residentId: ctx.resident.id,
          status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS", "REOPENED"] },
        },
      }),
      db.announcement.findMany({
        where: { propertyId: ctx.property.id },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
    ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome, {ctx.resident.firstName}
        </h1>
        <p className="text-sm text-muted-foreground">
          {ctx.property.name} · {ctx.organization.name}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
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
            <CardDescription>Agreement Status</CardDescription>
            <CardTitle className="text-xl">
              {ctx.resident.agreementStatus}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Open maintenance tickets: {openTickets}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recent Invoices</CardDescription>
            <CardTitle className="text-xl">{latestInvoices.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {latestInvoices[0]
              ? `${latestInvoices[0].number} · ${latestInvoices[0].status}`
              : "No invoices issued yet"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Property Announcements</CardTitle>
          <CardDescription>
            Latest updates for {ctx.property.name}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No announcements posted yet.
            </p>
          ) : (
            announcements.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-border bg-background p-3.5"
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
