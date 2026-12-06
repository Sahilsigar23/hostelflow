import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RoomsBoard } from "@/components/rooms/rooms-board";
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
import { listRoomsAndOccupancy } from "@/modules/rooms/service";

export const metadata: Metadata = {
  title: "Rooms & Beds | HostelFlow",
};

async function RoomsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let data;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "rooms:read",
    });
    data = await listRoomsAndOccupancy(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Room inventory access required</CardTitle>
            <CardDescription>
              You do not have permission to view room and bed inventory.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <RoomsBoard
      canWrite={hasStaffCapability(ctx.role, "rooms:write")}
      metrics={data.metrics}
      totalOrgBeds={data.totalOrgBeds}
      bedQuota={data.bedQuota}
      properties={data.properties}
    />
  );
}

export default function RoomsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading room and bed occupancy...
        </div>
      }
    >
      <RoomsContent />
    </Suspense>
  );
}
