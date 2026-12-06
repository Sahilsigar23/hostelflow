import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ResidentNoticesView } from "@/components/portal/resident-notices-view";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { listResidentNoticesAndAlerts } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Notices & Alerts | Resident Portal",
};

async function PortalNoticesContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let data;
  try {
    const ctx = await resolveResidentContextForUser(user);
    data = await listResidentNoticesAndAlerts(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      redirect("/login");
    }
    throw err;
  }

  return (
    <ResidentNoticesView
      announcements={data.announcements}
      notifications={data.notifications}
    />
  );
}

export default function PortalNoticesPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading notices...</div>
      }
    >
      <PortalNoticesContent />
    </Suspense>
  );
}
