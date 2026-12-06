import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ResidentDetailView } from "@/components/residents/resident-detail-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ForbiddenError,
  NotFoundError,
  getAuthenticatedUser,
  hasStaffCapability,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getScopedResidentDetail } from "@/modules/residents/service";

export const metadata: Metadata = {
  title: "Resident Profile | HostelFlow",
};

async function ResidentDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let detail;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "residents:read",
    });
    detail = await getScopedResidentDetail(ctx, id);
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof NotFoundError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>
              {err instanceof ForbiddenError
                ? "Resident access denied"
                : "Resident not found"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>{err.message}</p>
            <Link
              href="/residents"
              className="inline-block font-medium text-primary hover:underline"
            >
              Return to residents
            </Link>
          </CardContent>
        </Card>
      );
    }
    throw err;
  }

  return (
    <ResidentDetailView
      resident={detail.resident}
      sellableBeds={detail.sellableBeds}
      canWriteResidents={hasStaffCapability(ctx.role, "residents:write")}
      canWriteAllocations={hasStaffCapability(ctx.role, "allocations:write")}
    />
  );
}

export default function ResidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading resident profile...
        </div>
      }
    >
      <ResidentDetailContent params={params} />
    </Suspense>
  );
}
