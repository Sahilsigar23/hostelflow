import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AnnouncementsView } from "@/components/operations/announcements-view";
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
import { listScopedAnnouncementsAndReminders } from "@/modules/notifications/service";

export const metadata: Metadata = {
  title: "Announcements | HostelFlow",
};

async function AnnouncementsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let data;
  try {
    const ctx = await resolveStaffContextForUser(user, {
      capability: "announcements:write",
    });
    data = await listScopedAnnouncementsAndReminders(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Announcement permission required</CardTitle>
            <CardDescription>
              You do not have permission to publish property announcements.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <AnnouncementsView
      announcements={data.announcements}
      properties={data.properties}
    />
  );
}

export default function AnnouncementsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading announcements...
        </div>
      }
    >
      <AnnouncementsContent />
    </Suspense>
  );
}
