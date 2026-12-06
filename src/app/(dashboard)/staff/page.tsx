import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  StaffView,
  type PendingInviteItem,
  type StaffMemberItem,
} from "@/components/dashboard/staff-view";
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
import { listStaffAndInvitations } from "@/modules/organizations/staff-service";

export const metadata: Metadata = {
  title: "Staff & Access | HostelFlow",
};

async function StaffContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let memberItems: StaffMemberItem[];
  let inviteItems: PendingInviteItem[];
  let assignableProperties: Array<{ id: string; name: string }>;

  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "staff:manage",
    });
    const data = await listStaffAndInvitations(ctx);
    memberItems = data.memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.user.name ?? m.user.email ?? "Unnamed Staff",
      email: m.user.email ?? "",
      role: m.role,
      status: m.status,
      assignedProperties: m.user.assignments.map((a) => a.property),
    }));
    inviteItems = data.pendingInvitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expiresAt.toISOString(),
      propertyNames: inv.properties.map((p) => p.property.name),
    }));
    assignableProperties = data.assignableProperties;
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Staff management access required</CardTitle>
            <CardDescription>
              Only owners and administrators can invite staff and manage
              property access.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <StaffView
      currentUserId={ctx.user.id}
      actorRole={ctx.role}
      members={memberItems}
      pendingInvitations={inviteItems}
      assignableProperties={assignableProperties}
    />
  );
}

export default function StaffPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading staff roster...
        </div>
      }
    >
      <StaffContent />
    </Suspense>
  );
}
