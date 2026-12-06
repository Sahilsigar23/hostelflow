import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ResidentsDirectory } from "@/components/residents/residents-directory";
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
import { listScopedResidents } from "@/modules/residents/service";

export const metadata: Metadata = {
  title: "Residents | HostelFlow",
};

async function ResidentsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let data;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "residents:read",
    });
    data = await listScopedResidents(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Resident access required</CardTitle>
            <CardDescription>
              You do not have permission to view resident records.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <ResidentsDirectory
      canWrite={hasStaffCapability(ctx.role, "residents:write")}
      properties={data.properties}
      residents={data.residents}
    />
  );
}

export default function ResidentsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading residents...
        </div>
      }
    >
      <ResidentsContent />
    </Suspense>
  );
}
