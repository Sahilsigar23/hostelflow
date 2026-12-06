"use client";

import { TicketPriority, TicketStatus } from "@prisma/client";
import { Clock, PlusCircle, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  reopenResidentComplaintAction,
  submitResidentComplaintAction,
} from "@/app/actions/portal";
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

export interface ResidentComplaintRow {
  id: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  roomNumber: string | null;
  bedCode: string | null;
  assigneeName: string;
  createdAt: string;
  events: Array<{
    id: string;
    status: TicketStatus;
    note: string;
    actorName: string;
    createdAt: string;
  }>;
}

export function ResidentComplaintsView({
  tickets,
}: {
  tickets: ResidentComplaintRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [reopenTarget, setReopenTarget] = useState<ResidentComplaintRow | null>(
    null,
  );

  function handleSubmit(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await submitResidentComplaintAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setCreateOpen(false);
        router.refresh();
      }
    });
  }

  function handleReopen(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await reopenResidentComplaintAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setReopenTarget(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Maintenance &amp; Support Requests
          </h1>
          <p className="text-sm text-muted-foreground">
            Submit room or facility issues, track staff progress, and reopen
            unresolved tickets.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)} size="sm">
          <PlusCircle className="mr-2 h-4 w-4" />
          New Request
        </Button>
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      {tickets.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No maintenance tickets raised yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <Card key={t.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{t.title}</CardTitle>
                      <Badge variant="outline">{t.status}</Badge>
                      <Badge variant="secondary">{t.priority}</Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {t.roomNumber
                        ? `Room ${t.roomNumber}${t.bedCode ? ` (${t.bedCode})` : ""} · `
                        : ""}
                      Assigned to {t.assigneeName} &middot; Logged{" "}
                      {t.createdAt.slice(0, 10)}
                    </CardDescription>
                  </div>

                  {t.status === TicketStatus.RESOLVED ||
                  t.status === TicketStatus.CLOSED ? (
                    <Button
                      onClick={() => setReopenTarget(t)}
                      size="sm"
                      variant="outline"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Reopen
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{t.description}</p>
                {t.events.length > 0 ? (
                  <div className="space-y-1.5 rounded-md bg-muted/40 p-3 text-xs">
                    {t.events.map((ev) => (
                      <div className="flex items-start gap-2" key={ev.id}>
                        <Clock className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                        <div>
                          <span className="font-medium">{ev.status}</span> ·{" "}
                          {ev.actorName}:{" "}
                          <span className="text-muted-foreground">
                            {ev.note}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        description="Your request is routed directly to your property maintenance team."
        onClose={() => setCreateOpen(false)}
        open={createOpen}
        title="Submit Maintenance Request"
      >
        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="res-tk-title">Subject</Label>
            <Input
              id="res-tk-title"
              name="title"
              placeholder="Wi-Fi router disconnecting / bathroom tap leak"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="res-tk-priority">Urgency</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={TicketPriority.NORMAL}
              id="res-tk-priority"
              name="priority"
            >
              {Object.values(TicketPriority).map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="res-tk-desc">Description</Label>
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              id="res-tk-desc"
              name="description"
              placeholder="Describe the issue and preferred visit time..."
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setCreateOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description={
          reopenTarget
            ? `Explain why "${reopenTarget.title}" needs follow-up.`
            : undefined
        }
        onClose={() => setReopenTarget(null)}
        open={Boolean(reopenTarget)}
        title="Reopen Maintenance Ticket"
      >
        {reopenTarget ? (
          <form action={handleReopen} className="space-y-4">
            <input name="ticketId" type="hidden" value={reopenTarget.id} />
            <div className="space-y-1.5">
              <Label htmlFor="reopen-note">Reason</Label>
              <Input
                id="reopen-note"
                name="note"
                placeholder="Issue reoccurred after initial repair"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                onClick={() => setReopenTarget(null)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={isPending} type="submit">
                {isPending ? "Reopening..." : "Reopen Ticket"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}
