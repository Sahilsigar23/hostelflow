"use client";

import {
  BedDouble,
  DoorOpen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  archiveBedAction,
  archiveRoomAction,
  createBedAction,
  createRoomAction,
  createRoomTypeAction,
  toggleBedMaintenanceAction,
  updateBedAction,
} from "@/app/actions/rooms";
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
import { cn } from "@/lib/utils";
import type {
  EffectiveBedState,
  OccupancyMetrics,
} from "@/modules/rooms/availability";

export interface SerializedBedItem {
  id: string;
  code: string;
  effectiveState: EffectiveBedState;
  monthlyRent: string;
  residentName: string | null;
}

export interface SerializedRoomItem {
  id: string;
  number: string;
  roomTypeName: string;
  sharingCount: number;
  buildingName: string;
  floorName: string;
  floorLevel: number;
  beds: SerializedBedItem[];
}

export interface SerializedRoomProperty {
  id: string;
  name: string;
  roomTypes: Array<{ id: string; name: string; sharingCount: number }>;
  floors: Array<{ id: string; label: string }>;
  rooms: SerializedRoomItem[];
}

interface RoomsBoardProps {
  canWrite: boolean;
  metrics: OccupancyMetrics;
  totalOrgBeds: number;
  bedQuota: number;
  properties: SerializedRoomProperty[];
}

const STATE_BADGE_MAP: Record<
  EffectiveBedState,
  {
    label: string;
    variant: "success" | "default" | "warning" | "destructive";
    cardClass: string;
  }
> = {
  VACANT: {
    label: "Vacant",
    variant: "success",
    cardClass: "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/40",
  },
  OCCUPIED: {
    label: "Occupied",
    variant: "default",
    cardClass: "border-primary/30 bg-primary/5",
  },
  RESERVED: {
    label: "Reserved",
    variant: "warning",
    cardClass: "border-amber-200 bg-amber-50/50 dark:border-amber-900/40",
  },
  MAINTENANCE: {
    label: "Maintenance",
    variant: "destructive",
    cardClass: "border-red-200 bg-red-50/40 dark:border-red-900/40",
  },
};

export function RoomsBoard({
  canWrite,
  metrics,
  totalOrgBeds,
  bedQuota,
  properties,
}: RoomsBoardProps) {
  const router = useRouter();
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | EffectiveBedState>(
    "ALL",
  );
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [isPending, startTransition] = useTransition();

  // Modals
  const [roomTypeOpen, setRoomTypeOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [addBedTarget, setAddBedTarget] = useState<{
    propertyId: string;
    roomId: string;
    roomNumber: string;
  } | null>(null);
  const [editBedTarget, setEditBedTarget] = useState<{
    id: string;
    code: string;
    monthlyRent: string;
  } | null>(null);
  const [maintTarget, setMaintTarget] = useState<{
    id: string;
    code: string;
    currentlyInMaintenance: boolean;
  } | null>(null);
  const [archiveBedTarget, setArchiveBedTarget] = useState<{
    id: string;
    code: string;
  } | null>(null);
  const [archiveRoomTarget, setArchiveRoomTarget] = useState<{
    id: string;
    number: string;
  } | null>(null);

  // Create form state
  const [rtPropertyId, setRtPropertyId] = useState(properties[0]?.id ?? "");
  const [rtName, setRtName] = useState("");
  const [rtSharing, setRtSharing] = useState("2");

  const [roomPropId, setRoomPropId] = useState(properties[0]?.id ?? "");
  const [roomFloorId, setRoomFloorId] = useState(
    properties[0]?.floors[0]?.id ?? "",
  );
  const [roomTypeId, setRoomTypeId] = useState(
    properties[0]?.roomTypes[0]?.id ?? "",
  );
  const [roomNumber, setRoomNumber] = useState("");
  const [autoGenerateBeds, setAutoGenerateBeds] = useState(true);
  const [defaultRent, setDefaultRent] = useState("8500.00");

  const [newBedCode, setNewBedCode] = useState("");
  const [newBedRent, setNewBedRent] = useState("8500.00");

  const activeRoomProperty = useMemo(
    () => properties.find((p) => p.id === roomPropId) ?? properties[0],
    [properties, roomPropId],
  );

  function handleRoomPropertyChange(nextId: string) {
    setRoomPropId(nextId);
    const prop = properties.find((p) => p.id === nextId);
    setRoomFloorId(prop?.floors[0]?.id ?? "");
    setRoomTypeId(prop?.roomTypes[0]?.id ?? "");
  }

  const visibleProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties
      .filter(
        (p) => selectedPropertyId === "ALL" || p.id === selectedPropertyId,
      )
      .map((prop) => {
        const filteredRooms = prop.rooms
          .map((room) => {
            const roomMatches =
              !q ||
              room.number.toLowerCase().includes(q) ||
              room.roomTypeName.toLowerCase().includes(q) ||
              room.buildingName.toLowerCase().includes(q);

            const matchingBeds = room.beds.filter((bed) => {
              if (
                statusFilter !== "ALL" &&
                bed.effectiveState !== statusFilter
              ) {
                return false;
              }
              if (!q) return true;
              return (
                roomMatches ||
                bed.code.toLowerCase().includes(q) ||
                (bed.residentName ?? "").toLowerCase().includes(q)
              );
            });

            if (
              statusFilter === "ALL" &&
              room.beds.length === 0 &&
              roomMatches
            ) {
              return room;
            }
            if (matchingBeds.length === 0) return null;
            return { ...room, beds: matchingBeds };
          })
          .filter((r): r is SerializedRoomItem => r !== null);

        return { ...prop, rooms: filteredRooms };
      });
  }, [properties, selectedPropertyId, statusFilter, search]);

  function runRoomTypeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createRoomTypeAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setRoomTypeOpen(false);
        setRtName("");
        router.refresh();
      }
    });
  }

  function runRoomSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createRoomAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setRoomOpen(false);
        setRoomNumber("");
        router.refresh();
      }
    });
  }

  function runAddBedSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createBedAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setAddBedTarget(null);
        setNewBedCode("");
        router.refresh();
      }
    });
  }

  function runEditBedSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateBedAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setEditBedTarget(null);
        router.refresh();
      }
    });
  }

  function confirmMaintenanceToggle() {
    if (!maintTarget) return;
    startTransition(async () => {
      const res = await toggleBedMaintenanceAction(
        maintTarget.id,
        !maintTarget.currentlyInMaintenance,
      );
      setFeedback(res);
      if (res.status === "success") {
        setMaintTarget(null);
        router.refresh();
      }
    });
  }

  function confirmArchiveBed() {
    if (!archiveBedTarget) return;
    startTransition(async () => {
      const res = await archiveBedAction(archiveBedTarget.id);
      setFeedback(res);
      if (res.status === "success") {
        setArchiveBedTarget(null);
        router.refresh();
      }
    });
  }

  function confirmArchiveRoom() {
    if (!archiveRoomTarget) return;
    startTransition(async () => {
      const res = await archiveRoomAction(archiveRoomTarget.id);
      setFeedback(res);
      if (res.status === "success") {
        setArchiveRoomTarget(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Rooms &amp; Bed Occupancy
          </h1>
          <p className="text-sm text-muted-foreground">
            Live physical capacity, sellable vacancy, maintenance blocks, and
            bed inventory.
          </p>
        </div>

        {canWrite && properties.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRoomTypeOpen(true)}
            >
              <Plus className="size-4" />
              <span>Add room type</span>
            </Button>
            <Button type="button" onClick={() => setRoomOpen(true)}>
              <Plus className="size-4" />
              <span>Add room</span>
            </Button>
          </div>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Physical Beds</CardDescription>
            <CardTitle className="text-xl">{metrics.physicalBeds}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            Quota: {totalOrgBeds}/{bedQuota}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Sellable Beds</CardDescription>
            <CardTitle className="text-xl">{metrics.sellableBeds}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            Excludes maintenance
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Occupied</CardDescription>
            <CardTitle className="text-xl">{metrics.occupiedBeds}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            {metrics.occupancyPercent}% of sellable
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Reserved</CardDescription>
            <CardTitle className="text-xl">{metrics.reservedBeds}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            Held arrivals
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Sellable Vacant</CardDescription>
            <CardTitle className="text-xl text-emerald-700 dark:text-emerald-400">
              {metrics.sellableVacantBeds}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            Ready to allocate
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription>Maintenance</CardDescription>
            <CardTitle className="text-xl text-destructive">
              {metrics.maintenanceBeds}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 text-xs text-muted-foreground">
            Blocked from sale
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by property"
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="ALL">All scoped properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5">
            {(
              ["ALL", "VACANT", "OCCUPIED", "RESERVED", "MAINTENANCE"] as const
            ).map((status) => (
              <Button
                key={status}
                type="button"
                size="sm"
                variant={statusFilter === status ? "default" : "outline"}
                onClick={() => setStatusFilter(status)}
              >
                {status === "ALL"
                  ? "All states"
                  : STATE_BADGE_MAP[status].label}
              </Button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search room, bed, or resident..."
            className="pl-9"
          />
        </div>
      </div>

      {visibleProperties.every((p) => p.rooms.length === 0) ? (
        <Card>
          <CardContent className="py-12 text-center">
            <BedDouble className="mx-auto size-8 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium">
              No matching rooms or beds
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust your filters or add rooms under a configured building and
              floor.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {visibleProperties.map((prop) => {
            if (prop.rooms.length === 0) return null;
            return (
              <section key={prop.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold tracking-tight">
                    {prop.name}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    {prop.rooms.length} room(s) shown
                  </span>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  {prop.rooms.map((room) => (
                    <Card key={room.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="flex items-center gap-2 text-base">
                              <DoorOpen className="size-4 text-primary" />
                              <span>Room {room.number}</span>
                              <Badge variant="outline">
                                {room.roomTypeName}
                              </Badge>
                            </CardTitle>
                            <CardDescription className="mt-1 text-xs">
                              {room.buildingName} · {room.floorName} ·{" "}
                              {room.beds.length} bed(s)
                            </CardDescription>
                          </div>
                          {canWrite ? (
                            <div className="flex gap-1">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setAddBedTarget({
                                    propertyId: prop.id,
                                    roomId: room.id,
                                    roomNumber: room.number,
                                  });
                                  setNewBedCode(
                                    `${room.number}-${String.fromCharCode(65 + room.beds.length)}`,
                                  );
                                }}
                              >
                                <Plus className="size-3" />
                                <span>Bed</span>
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                aria-label={`Archive room ${room.number}`}
                                onClick={() =>
                                  setArchiveRoomTarget({
                                    id: room.id,
                                    number: room.number,
                                  })
                                }
                              >
                                <Trash2 className="size-3.5 text-muted-foreground" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </CardHeader>

                      <CardContent>
                        {room.beds.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No beds configured in this room yet.
                          </p>
                        ) : (
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {room.beds.map((bed) => {
                              const badgeInfo =
                                STATE_BADGE_MAP[bed.effectiveState];
                              return (
                                <div
                                  key={bed.id}
                                  className={cn(
                                    "flex flex-col justify-between rounded-lg border p-3",
                                    badgeInfo.cardClass,
                                  )}
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-sm font-semibold">
                                        {bed.code}
                                      </span>
                                      <Badge variant={badgeInfo.variant}>
                                        {badgeInfo.label}
                                      </Badge>
                                    </div>
                                    <p className="mt-1 text-xs font-medium text-foreground">
                                      ₹{bed.monthlyRent}/mo
                                    </p>
                                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                      {bed.residentName
                                        ? bed.residentName
                                        : bed.effectiveState === "MAINTENANCE"
                                          ? "Blocked for repair"
                                          : "Available for allocation"}
                                    </p>
                                  </div>

                                  {canWrite ? (
                                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="ghost"
                                        onClick={() =>
                                          setEditBedTarget({
                                            id: bed.id,
                                            code: bed.code,
                                            monthlyRent: bed.monthlyRent,
                                          })
                                        }
                                      >
                                        <Pencil className="size-3" />
                                        <span>Edit</span>
                                      </Button>
                                      {bed.effectiveState === "VACANT" ||
                                      bed.effectiveState === "MAINTENANCE" ? (
                                        <Button
                                          type="button"
                                          size="xs"
                                          variant="ghost"
                                          onClick={() =>
                                            setMaintTarget({
                                              id: bed.id,
                                              code: bed.code,
                                              currentlyInMaintenance:
                                                bed.effectiveState ===
                                                "MAINTENANCE",
                                            })
                                          }
                                        >
                                          <Wrench className="size-3" />
                                          <span>
                                            {bed.effectiveState ===
                                            "MAINTENANCE"
                                              ? "Release"
                                              : "Block"}
                                          </span>
                                        </Button>
                                      ) : null}
                                      {bed.effectiveState === "VACANT" ||
                                      bed.effectiveState === "MAINTENANCE" ? (
                                        <Button
                                          type="button"
                                          size="xs"
                                          variant="ghost"
                                          aria-label={`Archive bed ${bed.code}`}
                                          onClick={() =>
                                            setArchiveBedTarget({
                                              id: bed.id,
                                              code: bed.code,
                                            })
                                          }
                                        >
                                          <Trash2 className="size-3" />
                                        </Button>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add Room Type Dialog */}
      <Dialog
        open={roomTypeOpen}
        onClose={() => setRoomTypeOpen(false)}
        title="Add room type"
        description="Define sharing configurations (e.g., Single Studio, Twin Sharing AC)."
      >
        <form onSubmit={runRoomTypeSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rt-property">Property</Label>
            <select
              id="rt-property"
              name="propertyId"
              value={rtPropertyId}
              onChange={(e) => setRtPropertyId(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rt-name">Room type name</Label>
              <Input
                id="rt-name"
                name="name"
                required
                value={rtName}
                onChange={(e) => setRtName(e.target.value)}
                placeholder="Four Sharing Non-AC"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rt-sharing">Sharing count</Label>
              <Input
                id="rt-sharing"
                name="sharingCount"
                type="number"
                min={1}
                max={12}
                required
                value={rtSharing}
                onChange={(e) => setRtSharing(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRoomTypeOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Adding..." : "Create room type"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Add Room Dialog */}
      <Dialog
        open={roomOpen}
        onClose={() => setRoomOpen(false)}
        title="Add room"
        description="Assign the room to a floor and room type."
      >
        {activeRoomProperty &&
        (activeRoomProperty.floors.length === 0 ||
          activeRoomProperty.roomTypes.length === 0) ? (
          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              This property needs at least one building/floor and one room type
              before creating rooms.
            </p>
            <Link
              href={`/properties/${activeRoomProperty.id}`}
              className="inline-block font-medium text-primary hover:underline"
            >
              Configure buildings &amp; floors →
            </Link>
          </div>
        ) : (
          <form onSubmit={runRoomSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rm-property">Property</Label>
              <select
                id="rm-property"
                name="propertyId"
                value={roomPropId}
                onChange={(e) => handleRoomPropertyChange(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rm-floor">Floor</Label>
                <select
                  id="rm-floor"
                  name="floorId"
                  value={roomFloorId}
                  onChange={(e) => setRoomFloorId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
                >
                  {(activeRoomProperty?.floors ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rm-type">Room type</Label>
                <select
                  id="rm-type"
                  name="roomTypeId"
                  value={roomTypeId}
                  onChange={(e) => setRoomTypeId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
                >
                  {(activeRoomProperty?.roomTypes ?? []).map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.name} ({rt.sharingCount}-sharing)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rm-number">Room number</Label>
              <Input
                id="rm-number"
                name="number"
                required
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="102"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                name="autoGenerateBeds"
                checked={autoGenerateBeds}
                onChange={(e) => setAutoGenerateBeds(e.target.checked)}
                className="size-4 rounded border-input"
              />
              <span>Auto-generate beds matching room type sharing count</span>
            </label>

            {autoGenerateBeds ? (
              <div className="space-y-1.5">
                <Label htmlFor="rm-rent">
                  Default monthly rent per bed (₹)
                </Label>
                <Input
                  id="rm-rent"
                  name="defaultMonthlyRent"
                  required
                  value={defaultRent}
                  onChange={(e) => setDefaultRent(e.target.value)}
                />
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRoomOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating..." : "Create room"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Add Bed Dialog */}
      <Dialog
        open={Boolean(addBedTarget)}
        onClose={() => setAddBedTarget(null)}
        title={`Add bed to Room ${addBedTarget?.roomNumber ?? ""}`}
      >
        {addBedTarget ? (
          <form onSubmit={runAddBedSubmit} className="space-y-4">
            <input
              type="hidden"
              name="propertyId"
              value={addBedTarget.propertyId}
            />
            <input type="hidden" name="roomId" value={addBedTarget.roomId} />
            <div className="space-y-1.5">
              <Label htmlFor="new-bed-code">Bed code</Label>
              <Input
                id="new-bed-code"
                name="code"
                required
                value={newBedCode}
                onChange={(e) => setNewBedCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-bed-rent">Monthly rent (₹)</Label>
              <Input
                id="new-bed-rent"
                name="monthlyRent"
                required
                value={newBedRent}
                onChange={(e) => setNewBedRent(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddBedTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Adding..." : "Add bed"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* Edit Bed Dialog */}
      <Dialog
        open={Boolean(editBedTarget)}
        onClose={() => setEditBedTarget(null)}
        title={`Edit bed ${editBedTarget?.code ?? ""}`}
      >
        {editBedTarget ? (
          <form onSubmit={runEditBedSubmit} className="space-y-4">
            <input type="hidden" name="bedId" value={editBedTarget.id} />
            <div className="space-y-1.5">
              <Label htmlFor="edit-bed-code">Bed code</Label>
              <Input
                id="edit-bed-code"
                name="code"
                required
                value={editBedTarget.code}
                onChange={(e) =>
                  setEditBedTarget({ ...editBedTarget, code: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bed-rent">Monthly rent (₹)</Label>
              <Input
                id="edit-bed-rent"
                name="monthlyRent"
                required
                value={editBedTarget.monthlyRent}
                onChange={(e) =>
                  setEditBedTarget({
                    ...editBedTarget,
                    monthlyRent: e.target.value,
                  })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditBedTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving..." : "Save bed"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* Maintenance Confirmation Dialog */}
      <Dialog
        open={Boolean(maintTarget)}
        onClose={() => setMaintTarget(null)}
        title={
          maintTarget?.currentlyInMaintenance
            ? `Release bed ${maintTarget.code} from maintenance?`
            : `Block bed ${maintTarget?.code ?? ""} for maintenance?`
        }
        description={
          maintTarget?.currentlyInMaintenance
            ? "This bed will become vacant and sellable for resident allocation."
            : "Blocked beds are excluded from sellable vacancy and cannot be allocated until released."
        }
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setMaintTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={
              maintTarget?.currentlyInMaintenance ? "default" : "destructive"
            }
            disabled={isPending}
            onClick={confirmMaintenanceToggle}
          >
            {isPending
              ? "Updating..."
              : maintTarget?.currentlyInMaintenance
                ? "Release to vacant"
                : "Confirm block"}
          </Button>
        </div>
      </Dialog>

      {/* Archive Bed Dialog */}
      <Dialog
        open={Boolean(archiveBedTarget)}
        onClose={() => setArchiveBedTarget(null)}
        title={`Archive bed ${archiveBedTarget?.code ?? ""}?`}
        description="Archived beds retain historical allocation records and are removed from physical capacity."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setArchiveBedTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={confirmArchiveBed}
          >
            {isPending ? "Archiving..." : "Confirm archive"}
          </Button>
        </div>
      </Dialog>

      {/* Archive Room Dialog */}
      <Dialog
        open={Boolean(archiveRoomTarget)}
        onClose={() => setArchiveRoomTarget(null)}
        title={`Archive room ${archiveRoomTarget?.number ?? ""}?`}
        description="All beds in this room will be archived. Rooms with active or reserved allocations cannot be archived."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setArchiveRoomTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={confirmArchiveRoom}
          >
            {isPending ? "Archiving..." : "Confirm archive"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
