import { StaffRole } from "@prisma/client";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  PropertiesView,
  type PropertyCardItem,
} from "@/components/dashboard/properties-view";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { listScopedProperties } from "@/modules/properties/service";

export const metadata: Metadata = {
  title: "Properties | HostelFlow",
};

async function PropertiesContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let items: PropertyCardItem[];
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "property:manage",
    });
    const rows = await listScopedProperties(ctx, {
      includeArchived: ctx.role === StaffRole.OWNER,
    });
    items = rows.map((p) => ({
      id: p.id,
      name: p.name,
      addressLine: p.addressLine,
      city: p.city,
      state: p.state,
      postalCode: p.postalCode,
      billingDay: p.billingDay,
      noticePeriodDays: p.noticePeriodDays,
      defaultDeposit: p.defaultDeposit.toString(),
      archivedAt: p.archivedAt ? p.archivedAt.toISOString() : null,
      buildingsCount: p._count.buildings,
      roomsCount: p._count.rooms,
      bedsCount: p._count.beds,
      residentsCount: p._count.residents,
    }));
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Property management access required</CardTitle>
            <CardDescription>
              Only owners and administrators can manage property structures and
              policies.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <PropertiesView properties={items} isOwner={ctx.role === StaffRole.OWNER} />
  );
}

export default function PropertiesPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading properties...
        </div>
      }
    >
      <PropertiesContent />
    </Suspense>
  );
}
