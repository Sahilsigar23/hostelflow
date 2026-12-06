"use client";

import { BellRing, Megaphone, PlusCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createAnnouncementAction,
  sendDueRemindersAction,
} from "@/app/actions/announcements";
import type { ActionFeedback } from "@/app/actions/organizations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";

export interface AnnouncementPropertyOption {
  id: string;
  name: string;
  portalDueCount: number;
}

export interface AnnouncementRowItem {
  id: string;
  propertyId: string;
  propertyName: string;
  title: string;
  body: string;
  authorName: string;
  createdAt: string;
}

interface AnnouncementsViewProps {
  properties: AnnouncementPropertyOption[];
  announcements: AnnouncementRowItem[];
}

export function AnnouncementsView({
  properties,
  announcements,
}: AnnouncementsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [open, setOpen] = useState(false);

  function handlePublish(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await createAnnouncementAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setOpen(false);
        router.refresh();
      }
    });
  }

  function handleSendReminders(propertyId: string) {
    setFeedback({});
    const fd = new FormData();
    fd.set("propertyId", propertyId);
    startTransition(async () => {
      const res = await sendDueRemindersAction(fd);
      setFeedback(res);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Announcements &amp; Rent Reminders
          </h1>
          <p className="text-sm text-muted-foreground">
            Publish property notices and dispatch idempotent in-app due
            notifications to portal-enabled residents.
          </p>
        </div>

        {properties.length > 0 ? (
          <Button onClick={() => setOpen(true)} size="sm">
            <PlusCircle className="mr-2 h-4 w-4" />
            Publish Announcement
          </Button>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 md:grid-cols-2">
        {properties.map((p) => (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="text-base">{p.name}</CardTitle>
                <CardDescription>
                  {p.portalDueCount} open invoice(s) with portal access
                </CardDescription>
              </div>
              <Button
                disabled={isPending || p.portalDueCount === 0}
                onClick={() => handleSendReminders(p.id)}
                size="sm"
                variant="outline"
              >
                <BellRing className="mr-1.5 h-3.5 w-3.5" />
                Send Rent Reminders
              </Button>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notice Board History</CardTitle>
          <CardDescription>
            Visible to residents of the targeted property on their portal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {announcements.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No announcements published yet.
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div className="rounded-lg border p-4" key={a.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <span className="font-semibold">{a.title}</span>
                    </div>
                    <Badge variant="outline">{a.propertyName}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{a.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Posted by {a.authorName} · {a.createdAt.slice(0, 10)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        description="Broadcast a notice to residents of the chosen property."
        onClose={() => setOpen(false)}
        open={open}
        title="Publish Property Announcement"
      >
        <form action={handlePublish} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ann-prop">Property</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={properties[0]?.id}
              id="ann-prop"
              name="propertyId"
              required
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ann-title">Title</Label>
            <Input
              id="ann-title"
              name="title"
              placeholder="Scheduled water tank maintenance"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ann-body">Message</Label>
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              id="ann-body"
              name="body"
              placeholder="Water supply will pause between 11:00 AM and 1:00 PM..."
              required
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              className="h-4 w-4 rounded border-input"
              defaultChecked
              name="notifyResidents"
              type="checkbox"
            />
            <span>Also send in-app portal notification to residents</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Publishing..." : "Publish Notice"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
