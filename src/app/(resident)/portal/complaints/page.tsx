import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ResidentComplaintsView } from "@/components/portal/resident-complaints-view";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { listResidentComplaints } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Maintenance Requests | Resident Portal",
};

async function PortalComplaintsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let tickets;
  try {
    const ctx = await resolveResidentContextForUser(user);
    tickets = await listResidentComplaints(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      redirect("/login");
    }
    throw err;
  }

  return <ResidentComplaintsView tickets={tickets} />;
}

export default function PortalComplaintsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading maintenance requests...
        </div>
      }
    >
      <PortalComplaintsContent />
    </Suspense>
  );
}
