import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrganizationSettingsForm } from "@/components/dashboard/organization-settings-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { getOrganizationDetails } from "@/modules/organizations/service";

export const metadata: Metadata = {
  title: "Organization Settings | HostelFlow",
};

async function SettingsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let details;
  try {
    const ctx = await resolveStaffContextForUser(user, {
      capability: "org:manage",
    });
    details = await getOrganizationDetails(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Owner access required</CardTitle>
            <CardDescription>
              Only organization owners can view and edit organization-wide
              settings and plan quotas.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  const {
    organization,
    bedCount,
    activeStaffCount,
    propertyCount,
    recentAuditLogs,
  } = details;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Organization Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage workspace configuration, plan capacity, and recent audit
          events.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Plan Tier</CardDescription>
            <CardTitle className="flex items-center gap-2 text-xl">
              <span>{organization.plan}</span>
              <Badge variant="outline">Active</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Bed quota: {bedCount} / {organization.bedQuota} beds used
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Properties</CardDescription>
            <CardTitle className="text-xl">{propertyCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Workspace slug: {organization.slug}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Staff</CardDescription>
            <CardTitle className="text-xl">{activeStaffCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Role-scoped memberships
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile &amp; Accommodation Mode</CardTitle>
          <CardDescription>
            Changes apply across all properties in {organization.name}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrganizationSettingsForm
            initialName={organization.name}
            initialMode={organization.mode}
            initialTimezone={organization.timezone}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Audit Trail</CardTitle>
          <CardDescription>
            Append-only log of security and structural changes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {recentAuditLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No audit events yet.
            </p>
          ) : (
            recentAuditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-1 rounded-lg border border-border bg-background px-3.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{log.action}</Badge>
                    <span className="text-xs font-medium text-foreground">
                      {log.summary}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Actor: {log.actor?.email ?? "System"}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading organization settings...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
