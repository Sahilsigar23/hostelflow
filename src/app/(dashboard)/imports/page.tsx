import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BulkImportView } from "@/components/imports/bulk-import-view";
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
import { listBulkImportBatches } from "@/modules/imports/service";

export const metadata: Metadata = {
  title: "Bulk CSV Import | HostelFlow",
};

async function ImportsContent() {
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
    data = await listBulkImportBatches(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Imports access denied</CardTitle>
            <CardDescription>
              You do not have permission to view or run bulk resident CSV
              imports.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <BulkImportView
      batches={data.batches}
      canWrite={hasStaffCapability(ctx.role, "residents:write")}
      properties={data.properties}
    />
  );
}

export default function ImportsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading CSV import console...
        </div>
      }
    >
      <ImportsContent />
    </Suspense>
  );
}
