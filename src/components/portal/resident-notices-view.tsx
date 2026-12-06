"use client";

import { Bell, Check, Megaphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import { markNotificationReadAction } from "@/app/actions/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToastBanner } from "@/components/ui/toast-banner";

interface ResidentNoticesViewProps {
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    authorName: string;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    readAt: string | null;
    createdAt: string;
  }>;
}

export function ResidentNoticesView({
  announcements,
  notifications,
}: ResidentNoticesViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});

  function handleMarkRead(notificationId: string) {
    setFeedback({});
    const fd = new FormData();
    fd.set("notificationId", notificationId);
    startTransition(async () => {
      const res = await markNotificationReadAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Notices &amp; Inbox Alerts
        </h1>
        <p className="text-sm text-muted-foreground">
          Rent reminders, ticket progress alerts, and property-wide
          announcements.
        </p>
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Personal Alerts</CardTitle>
          <CardDescription>
            Deduplicated in-app notifications for your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {notifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No personal alerts in your inbox.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3.5"
                key={n.id}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Bell className="h-3.5 w-3.5 text-primary" />
                    <span className="text-sm font-medium">{n.title}</span>
                    {!n.readAt ? (
                      <Badge variant="warning">Unread</Badge>
                    ) : (
                      <Badge variant="outline">Read</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{n.body}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {n.createdAt.slice(0, 10)}
                  </p>
                </div>

                {!n.readAt ? (
                  <Button
                    disabled={isPending}
                    onClick={() => handleMarkRead(n.id)}
                    size="sm"
                    variant="outline"
                  >
                    <Check className="mr-1 h-3.5 w-3.5" />
                    Mark read
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Property Notice Board</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No property announcements yet.
            </p>
          ) : (
            announcements.map((a) => (
              <div className="rounded-lg border p-4" key={a.id}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-primary" />
                    <span className="font-medium">{a.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {a.createdAt.slice(0, 10)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">{a.body}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
