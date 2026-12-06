import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MaintenanceView } from "@/components/operations/maintenance-view";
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
import { listScopedTickets } from "@/modules/maintenance/service";

export const metadata: Metadata = {
  title: "Maintenance & Complaints | HostelFlow",
};

async function MaintenanceContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let data;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "maintenance:read",
    });
    data = await listScopedTickets(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Maintenance access required</CardTitle>
            <CardDescription>
              You do not have permission to access maintenance work orders.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <MaintenanceView
      canWrite={hasStaffCapability(ctx.role, "maintenance:write")}
      properties={data.properties}
      rooms={data.rooms}
      staffMembers={data.staffMembers}
      tickets={data.tickets}
    />
  );
}

export default function MaintenancePage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading maintenance queue...
        </div>
      }
    >
      <MaintenanceContent />
    </Suspense>
  );
}
