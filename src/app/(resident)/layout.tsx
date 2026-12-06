import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ResidentShell } from "@/components/layout/resident-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
} from "@/lib/permissions";

function ResidentLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6 text-sm text-muted-foreground">
      Loading resident portal...
    </div>
  );
}

async function ResidentGuard({ children }: { children: ReactNode }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let context;
  try {
    context = await resolveResidentContextForUser(user);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Resident profile not linked</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                This account is not linked to an active resident profile. If you
                are a staff member, open the operations dashboard.
              </p>
              <div className="flex gap-3">
                <Link
                  href="/overview"
                  className="font-medium text-primary hover:underline"
                >
                  Go to Staff Dashboard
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
    <ResidentShell
      organizationName={context.organization.name}
      propertyName={context.property.name}
      residentName={`${context.resident.firstName} ${context.resident.lastName}`}
      residentStatus={context.resident.status}
    >
      {children}
    </ResidentShell>
  );
}

export default function ResidentLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ResidentLoading />}>
      <ResidentGuard>{children}</ResidentGuard>
    </Suspense>
  );
}
