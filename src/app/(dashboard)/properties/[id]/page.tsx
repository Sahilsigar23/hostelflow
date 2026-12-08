import { StaffRole } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  PropertyDetailView,
  type PropertyDetailData,
} from "@/components/dashboard/property-detail-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ForbiddenError,
  NotFoundError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getScopedPropertyDetail } from "@/modules/properties/service";

export const metadata: Metadata = {
  title: "Property Details | HostelFlow",
};

async function PropertyDetailContent({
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
  let data: PropertyDetailData;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "property:manage",
    });
    const property = await getScopedPropertyDetail(ctx, id);
    data = {
      id: property.id,
      name: property.name,
      addressLine: property.addressLine,
      city: property.city,
      state: property.state,
      postalCode: property.postalCode,
      billingDay: property.billingDay,
      noticePeriodDays: property.noticePeriodDays,
      defaultDeposit: property.defaultDeposit.toString(),
      lateFeeType: property.lateFeeType,
      lateFeeGraceDays: property.lateFeeGraceDays,
      lateFeeValue: property.lateFeeValue.toString(),
      lateFeeCap: (property.lateFeeCap ?? 0).toString(),
      archivedAt: property.archivedAt
        ? property.archivedAt.toISOString()
        : null,
      roomsCount: property._count.rooms,
      bedsCount: property._count.beds,
      residentsCount: property._count.residents,
      buildings: property.buildings.map((b) => ({
        id: b.id,
        name: b.name,
        floors: b.floors.map((f) => ({
          id: f.id,
          name: f.name,
          level: f.level,
          roomsCount: f._count.rooms,
        })),
      })),
    };
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof NotFoundError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>
              {err instanceof ForbiddenError
                ? "Property access denied"
                : "Property not found"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>{err.message}</p>
            <Link
              href="/properties"
              className="inline-block font-medium text-primary hover:underline"
            >
              Return to properties
            </Link>
          </CardContent>
        </Card>
      );
    }
    throw err;
  }

  return (
    <PropertyDetailView
      property={data}
      isOwner={ctx.role === StaffRole.OWNER}
    />
  );
}

export default function PropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading property structure...
        </div>
      }
    >
      <PropertyDetailContent params={params} />
    </Suspense>
  );
}
