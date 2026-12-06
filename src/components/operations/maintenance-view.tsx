"use client";

import { TicketPriority, TicketStatus } from "@prisma/client";
import { Clock, PlusCircle, Search, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  createStaffTicketAction,
  updateTicketWorkflowAction,
} from "@/app/actions/maintenance";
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

export interface TicketEventItem {
  id: string;
  status: TicketStatus;
  note: string;
  actorName: string;
  createdAt: string;
}

export interface TicketRowItem {
  id: string;
  propertyId: string;
  propertyName: string;
  roomNumber: string | null;
  bedCode: string | null;
  residentId: string | null;
  residentName: string | null;
  assigneeId: string | null;
  assigneeName: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  updatedAt: string;
  events: TicketEventItem[];
}

const STATUS_BADGE: Record<
  TicketStatus,
  "warning" | "secondary" | "success" | "destructive" | "outline"
> = {
  OPEN: "warning",
  ASSIGNED: "secondary",
  IN_PROGRESS: "secondary",
  RESOLVED: "success",
  REOPENED: "destructive",
  CLOSED: "outline",
};

const PRIORITY_BADGE: Record<
  TicketPriority,
  "outline" | "secondary" | "warning" | "destructive"
> = {
  LOW: "outline",
  NORMAL: "secondary",
  HIGH: "warning",
  EMERGENCY: "destructive",
};

interface MaintenanceViewProps {
  canWrite: boolean;
  properties: Array<{ id: string; name: string }>;
  rooms: Array<{ id: string; propertyId: string; number: string }>;
  staffMembers: Array<{ id: string; name: string; role: string }>;
  tickets: TicketRowItem[];
}

export function MaintenanceView({
  canWrite,
  properties,
  rooms,
  staffMembers,
  tickets,
}: MaintenanceViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    properties[0]?.id ?? "",
  );
  const [activeTicket, setActiveTicket] = useState<TicketRowItem | null>(null);

  const propertyRooms = useMemo(
    () => rooms.filter((r) => r.propertyId === selectedPropertyId),
    [rooms, selectedPropertyId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (propertyFilter !== "ALL" && t.propertyId !== propertyFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && t.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.residentName ?? "").toLowerCase().includes(q) ||
        (t.roomNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [tickets, propertyFilter, statusFilter, search]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let emergency = 0;
    for (const t of filtered) {
      if (
        t.status === TicketStatus.OPEN ||
        t.status === TicketStatus.REOPENED
      ) {
        open += 1;
      } else if (
        t.status === TicketStatus.ASSIGNED ||
        t.status === TicketStatus.IN_PROGRESS
      ) {
        inProgress += 1;
      }
      if (
        t.priority === TicketPriority.EMERGENCY &&
        t.status !== TicketStatus.CLOSED &&
        t.status !== TicketStatus.RESOLVED
      ) {
        emergency += 1;
      }
    }
    return { open, inProgress, emergency };
  }, [filtered]);

  function handleCreateTicket(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await createStaffTicketAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setCreateOpen(false);
        router.refresh();
      }
    });
  }

  function handleUpdateWorkflow(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await updateTicketWorkflowAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setActiveTicket(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Maintenance &amp; Complaints
          </h1>
          <p className="text-sm text-muted-foreground">
            Track resident and property work orders from intake through
            assignment, resolution, and closure.
          </p>
        </div>

        {canWrite && properties.length > 0 ? (
          <Button onClick={() => setCreateOpen(true)} size="sm">
            <PlusCircle className="mr-2 h-4 w-4" />
            Log Ticket
          </Button>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open / Reopened</CardDescription>
            <CardTitle className="text-2xl">{counts.open}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Assigned / In Progress</CardDescription>
            <CardTitle className="text-2xl">{counts.inProgress}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Emergency</CardDescription>
            <CardTitle className="text-2xl">{counts.emergency}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Ticket Queue</CardTitle>
              <CardDescription>
                Scoped to authorized properties. Updates write an immutable
                event timeline.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Search tickets"
                  className="h-9 w-52 pl-8"
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Issue, room, resident"
                  value={search}
                />
              </div>
              <select
                aria-label="Filter tickets by property"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setPropertyFilter(e.target.value)}
                value={propertyFilter}
              >
                <option value="ALL">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter tickets by status"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setStatusFilter(e.target.value)}
                value={statusFilter}
              >
                <option value="ALL">All Statuses</option>
                {Object.values(TicketStatus).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No maintenance tickets match your filters.
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((t) => (
                <div className="rounded-lg border p-4" key={t.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{t.title}</span>
                        <Badge variant={STATUS_BADGE[t.status]}>
                          {t.status}
                        </Badge>
                        <Badge variant={PRIORITY_BADGE[t.priority]}>
                          {t.priority}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.propertyName}
                        {t.roomNumber ? ` · Room ${t.roomNumber}` : ""}
                        {t.bedCode ? ` (${t.bedCode})` : ""}
                        {t.residentName ? ` · Resident: ${t.residentName}` : ""}
                        {` · Assignee: ${t.assigneeName}`}
                      </p>
                    </div>

                    {canWrite ? (
                      <Button
                        onClick={() => setActiveTicket(t)}
                        size="sm"
                        variant="outline"
                      >
                        <Wrench className="mr-1.5 h-3.5 w-3.5" />
                        Update / Timeline ({t.events.length})
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        description="Log a room or property maintenance work order."
        onClose={() => setCreateOpen(false)}
        open={createOpen}
        title="Log Maintenance Ticket"
      >
        <form action={handleCreateTicket} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tk-prop">Property</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                id="tk-prop"
                name="propertyId"
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                required
                value={selectedPropertyId}
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tk-room">Room (Optional)</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue=""
                id="tk-room"
                name="roomId"
              >
                <option value="">Common area / general</option>
                {propertyRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Room {r.number}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tk-title">Title</Label>
            <Input
              id="tk-title"
              name="title"
              placeholder="Water heater not heating"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tk-desc">Description</Label>
            <textarea
              className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              id="tk-desc"
              name="description"
              placeholder="Include exact room / appliance details..."
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tk-priority">Priority</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue={TicketPriority.NORMAL}
                id="tk-priority"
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
              <Label htmlFor="tk-assignee">Assign To (Optional)</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue=""
                id="tk-assignee"
                name="assigneeId"
              >
                <option value="">Unassigned</option>
                {staffMembers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>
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
              {isPending ? "Saving..." : "Create Ticket"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description={
          activeTicket
            ? `${activeTicket.propertyName} — Current status: ${activeTicket.status}`
            : undefined
        }
        onClose={() => setActiveTicket(null)}
        open={Boolean(activeTicket)}
        title={activeTicket ? activeTicket.title : "Update Ticket"}
      >
        {activeTicket ? (
          <div className="space-y-4">
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md bg-muted/40 p-3 text-xs">
              <p className="font-medium text-muted-foreground">
                Activity Timeline
              </p>
              {activeTicket.events.map((ev) => (
                <div className="flex items-start gap-2" key={ev.id}>
                  <Clock className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                  <div>
                    <span className="font-medium">{ev.status}</span> ·{" "}
                    <span>{ev.actorName}</span>
                    <div className="text-muted-foreground">{ev.note}</div>
                  </div>
                </div>
              ))}
            </div>

            <form action={handleUpdateWorkflow} className="space-y-3">
              <input name="ticketId" type="hidden" value={activeTicket.id} />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="up-status">New Status</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    defaultValue={activeTicket.status}
                    id="up-status"
                    name="status"
                  >
                    {Object.values(TicketStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="up-assignee">Assignee</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    defaultValue={activeTicket.assigneeId ?? ""}
                    id="up-assignee"
                    name="assigneeId"
                  >
                    <option value="">Unassigned</option>
                    {staffMembers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="up-note">Work Note / Resolution</Label>
                <Input
                  id="up-note"
                  name="note"
                  placeholder="Replaced thermostat valve and tested hot water"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  onClick={() => setActiveTicket(null)}
                  type="button"
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button disabled={isPending} type="submit">
                  {isPending ? "Updating..." : "Save Update"}
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
