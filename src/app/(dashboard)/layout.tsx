import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveStaffContextForUser,
} from "@/lib/permissions";

function DashboardLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6 text-sm text-muted-foreground">
      Loading workspace...
    </div>
  );
}

async function DashboardGuard({ children }: { children: ReactNode }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let context;
  try {
    context = await resolveStaffContextForUser(user);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Staff access required</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                Your account does not have an active staff membership for the
                operations dashboard.
              </p>
              <div className="flex gap-3">
                <Link
                  href="/portal"
                  className="font-medium text-primary hover:underline"
                >
                  Go to Resident Portal
                </Link>
                <Link
                  href="/login"
                  className="font-medium text-foreground hover:underline"
                >
                  Switch account
                </Link>
              </div>
            </CardContent>
          </Card>
        </main>
      );
    }
    throw err;
  }

  return (
    <DashboardShell
      organizationName={context.organization.name}
      organizationMode={context.organization.mode}
      planTier={context.organization.plan}
      role={context.role}
      userName={context.user.name ?? context.user.email}
      userEmail={context.user.email}
      scopedPropertyNames={context.allowedProperties.map((p) => p.name)}
    >
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardGuard>{children}</DashboardGuard>
    </Suspense>
  );
}
