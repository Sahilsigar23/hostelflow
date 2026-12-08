"use client";

import { ArrowLeft, Building, Layers, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  archivePropertyAction,
  createBuildingAction,
  createFloorAction,
  renameBuildingAction,
  renameFloorAction,
  updatePropertyAction,
} from "@/app/actions/properties";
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

export interface PropertyDetailData {
  id: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  billingDay: number;
  noticePeriodDays: number;
  defaultDeposit: string;
  lateFeeType: "NONE" | "FIXED" | "PERCENTAGE";
  lateFeeGraceDays: number;
  lateFeeValue: string;
  lateFeeCap: string;
  archivedAt: string | null;
  roomsCount: number;
  bedsCount: number;
  residentsCount: number;
  buildings: Array<{
    id: string;
    name: string;
    floors: Array<{
      id: string;
      name: string;
      level: number;
      roomsCount: number;
    }>;
  }>;
}

interface PropertyDetailViewProps {
  property: PropertyDetailData;
  isOwner: boolean;
}

const INITIAL_FEEDBACK: ActionFeedback = {};

export function PropertyDetailView({
  property,
  isOwner,
}: PropertyDetailViewProps) {
  const router = useRouter();
  const boundUpdate = updatePropertyAction.bind(null, property.id);
  const boundAddBuilding = createBuildingAction.bind(null, property.id);
  const boundAddFloor = createFloorAction.bind(null, property.id);

  const [updateState, updateFormAction, isUpdating] = useActionState(
    boundUpdate,
    INITIAL_FEEDBACK,
  );
  const [buildingState, buildingFormAction, isAddingBuilding] = useActionState(
    boundAddBuilding,
    INITIAL_FEEDBACK,
  );
  const [floorState, floorFormAction, isAddingFloor] = useActionState(
    boundAddFloor,
    INITIAL_FEEDBACK,
  );

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveFeedback, setArchiveFeedback] = useState<ActionFeedback>({});
  const [renameFeedback, setRenameFeedback] = useState<ActionFeedback>({});
  const [isPendingTransition, startTransition] = useTransition();

  const [policyForm, setPolicyForm] = useState({
    name: property.name,
    addressLine: property.addressLine,
    city: property.city,
    state: property.state,
    postalCode: property.postalCode,
    billingDay: String(property.billingDay),
    noticePeriodDays: String(property.noticePeriodDays),
    defaultDeposit: property.defaultDeposit,
    lateFeeType: property.lateFeeType,
    lateFeeGraceDays: String(property.lateFeeGraceDays),
    lateFeeValue: property.lateFeeValue,
    lateFeeCap: property.lateFeeCap,
  });

  const [newBuildingName, setNewBuildingName] = useState("");
  const [floorForms, setFloorForms] = useState<
    Record<string, { name: string; level: string }>
  >({});

  const [editingBuilding, setEditingBuilding] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [editingFloor, setEditingFloor] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const isArchived = property.archivedAt !== null;

  function handleArchive() {
    startTransition(async () => {
      const res = await archivePropertyAction(property.id);
      setArchiveFeedback(res);
      if (res.status === "success") {
        setArchiveOpen(false);
        router.refresh();
      }
    });
  }

  function handleRenameBuilding(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBuilding) return;
    startTransition(async () => {
      const res = await renameBuildingAction(
        property.id,
        editingBuilding.id,
        editingBuilding.name,
      );
      setRenameFeedback(res);
      if (res.status === "success") {
        setEditingBuilding(null);
        router.refresh();
      }
    });
  }

  function handleRenameFloor(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFloor) return;
    startTransition(async () => {
      const res = await renameFloorAction(
        property.id,
        editingFloor.id,
        editingFloor.name,
      );
      setRenameFeedback(res);
      if (res.status === "success") {
        setEditingFloor(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/properties"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to properties</span>
          </Link>
          <div className="mt-2 flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {property.name}
            </h1>
            {isArchived ? (
              <Badge variant="warning">Archived</Badge>
            ) : (
              <Badge variant="success">Active</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {property.roomsCount} rooms · {property.bedsCount} beds ·{" "}
            {property.residentsCount} residents
          </p>
        </div>

        {isOwner && !isArchived ? (
          <Button
            type="button"
            variant="destructive"
            onClick={() => setArchiveOpen(true)}
          >
            Archive property
          </Button>
        ) : null}
      </div>

      <ToastBanner
        status={archiveFeedback.status}
        message={archiveFeedback.message}
      />

      <Card>
        <CardHeader>
          <CardTitle>Address &amp; Billing Policies</CardTitle>
          <CardDescription>
            Default billing cycle day, notice period, and security deposit for
            this property.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateFormAction} className="space-y-4">
            <ToastBanner
              status={updateState.status}
              message={updateState.message}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="detail-name">Property name</Label>
                <Input
                  id="detail-name"
                  name="name"
                  required
                  disabled={isArchived}
                  value={policyForm.name}
                  onChange={(e) =>
                    setPolicyForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-address">Street address</Label>
                <Input
                  id="detail-address"
                  name="addressLine"
                  required
                  disabled={isArchived}
                  value={policyForm.addressLine}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      addressLine: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="detail-city">City</Label>
                <Input
                  id="detail-city"
                  name="city"
                  required
                  disabled={isArchived}
                  value={policyForm.city}
                  onChange={(e) =>
                    setPolicyForm((f) => ({ ...f, city: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-state">State</Label>
                <Input
                  id="detail-state"
                  name="state"
                  required
                  disabled={isArchived}
                  value={policyForm.state}
                  onChange={(e) =>
                    setPolicyForm((f) => ({ ...f, state: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-postal">Postal code</Label>
                <Input
                  id="detail-postal"
                  name="postalCode"
                  required
                  disabled={isArchived}
                  value={policyForm.postalCode}
                  onChange={(e) =>
                    setPolicyForm((f) => ({ ...f, postalCode: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="detail-billing">Billing day (1–28)</Label>
                <Input
                  id="detail-billing"
                  name="billingDay"
                  type="number"
                  min={1}
                  max={28}
                  required
                  disabled={isArchived}
                  value={policyForm.billingDay}
                  onChange={(e) =>
                    setPolicyForm((f) => ({ ...f, billingDay: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-notice">Notice period (days)</Label>
                <Input
                  id="detail-notice"
                  name="noticePeriodDays"
                  type="number"
                  min={0}
                  max={90}
                  required
                  disabled={isArchived}
                  value={policyForm.noticePeriodDays}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      noticePeriodDays: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-deposit">Default deposit (₹)</Label>
                <Input
                  id="detail-deposit"
                  name="defaultDeposit"
                  required
                  disabled={isArchived}
                  value={policyForm.defaultDeposit}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      defaultDeposit: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-late-fee-type">Late fee mode</Label>
                <select
                  id="detail-late-fee-type"
                  name="lateFeeType"
                  disabled={isArchived}
                  value={policyForm.lateFeeType}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      lateFeeType: e.target.value as
                        "NONE" | "FIXED" | "PERCENTAGE",
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="NONE">Disabled (None)</option>
                  <option value="FIXED">Fixed INR</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-late-fee-grace">
                  Grace period (days)
                </Label>
                <Input
                  id="detail-late-fee-grace"
                  name="lateFeeGraceDays"
                  type="number"
                  min={0}
                  max={30}
                  required
                  disabled={isArchived}
                  value={policyForm.lateFeeGraceDays}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      lateFeeGraceDays: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-late-fee-value">
                  {policyForm.lateFeeType === "PERCENTAGE"
                    ? "Late fee rate (%)"
                    : "Late fee amount (₹)"}
                </Label>
                <Input
                  id="detail-late-fee-value"
                  name="lateFeeValue"
                  required
                  disabled={isArchived}
                  value={policyForm.lateFeeValue}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      lateFeeValue: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-late-fee-cap">
                  Late fee cap (₹, 0 = no cap)
                </Label>
                <Input
                  id="detail-late-fee-cap"
                  name="lateFeeCap"
                  required
                  disabled={isArchived}
                  value={policyForm.lateFeeCap}
                  onChange={(e) =>
                    setPolicyForm((f) => ({
                      ...f,
                      lateFeeCap: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            {!isArchived ? (
              <Button type="submit" disabled={isUpdating}>
                {isUpdating ? "Saving..." : "Save property policies"}
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Buildings &amp; Floors</CardTitle>
          <CardDescription>
            Organize blocks/wings and floor levels for room inventory.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ToastBanner
            status={
              buildingState.status ?? floorState.status ?? renameFeedback.status
            }
            message={
              buildingState.message ??
              floorState.message ??
              renameFeedback.message
            }
          />

          {!isArchived ? (
            <form
              action={(fd) => {
                buildingFormAction(fd);
                setNewBuildingName("");
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="max-w-xs flex-1 space-y-1.5">
                <Label htmlFor="new-building-name">Add building / block</Label>
                <Input
                  id="new-building-name"
                  name="name"
                  required
                  value={newBuildingName}
                  onChange={(e) => setNewBuildingName(e.target.value)}
                  placeholder="e.g. Block B"
                />
              </div>
              <Button type="submit" disabled={isAddingBuilding}>
                <Plus className="size-4" />
                <span>{isAddingBuilding ? "Adding..." : "Add building"}</span>
              </Button>
            </form>
          ) : null}

          {property.buildings.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <Building className="mx-auto size-7 text-muted-foreground/60" />
              <p className="mt-2 text-sm font-medium">No buildings yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add a building or wing above to start defining floors.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {property.buildings.map((building) => {
                const draft = floorForms[building.id] ?? {
                  name: "",
                  level: String(building.floors.length + 1),
                };

                return (
                  <div
                    key={building.id}
                    className="rounded-lg border border-border bg-background p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Building className="size-4 text-primary" />
                        <h3 className="font-semibold text-foreground">
                          {building.name}
                        </h3>
                        <Badge variant="outline">
                          {building.floors.length}{" "}
                          {building.floors.length === 1 ? "floor" : "floors"}
                        </Badge>
                      </div>
                      {!isArchived ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditingBuilding({
                              id: building.id,
                              name: building.name,
                            })
                          }
                        >
                          <Pencil className="size-3.5" />
                          <span>Rename</span>
                        </Button>
                      ) : null}
                    </div>

                    <div className="mt-3 space-y-2">
                      {building.floors.map((floor) => (
                        <div
                          key={floor.id}
                          className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2">
                            <Layers className="size-3.5 text-muted-foreground" />
                            <span className="font-medium">{floor.name}</span>
                            <span className="text-xs text-muted-foreground">
                              Level {floor.level} · {floor.roomsCount} rooms
                            </span>
                          </div>
                          {!isArchived ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() =>
                                setEditingFloor({
                                  id: floor.id,
                                  name: floor.name,
                                })
                              }
                            >
                              Rename
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    {!isArchived ? (
                      <form
                        action={(fd) => {
                          floorFormAction(fd);
                          setFloorForms((prev) => ({
                            ...prev,
                            [building.id]: {
                              name: "",
                              level: String(building.floors.length + 2),
                            },
                          }));
                        }}
                        className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-end"
                      >
                        <input
                          type="hidden"
                          name="buildingId"
                          value={building.id}
                        />
                        <div className="flex-1 space-y-1">
                          <Label htmlFor={`floor-name-${building.id}`}>
                            Floor name
                          </Label>
                          <Input
                            id={`floor-name-${building.id}`}
                            name="name"
                            required
                            value={draft.name}
                            onChange={(e) =>
                              setFloorForms((prev) => ({
                                ...prev,
                                [building.id]: {
                                  ...draft,
                                  name: e.target.value,
                                },
                              }))
                            }
                            placeholder="e.g. Third Floor"
                          />
                        </div>
                        <div className="w-28 space-y-1">
                          <Label htmlFor={`floor-level-${building.id}`}>
                            Level
                          </Label>
                          <Input
                            id={`floor-level-${building.id}`}
                            name="level"
                            type="number"
                            required
                            value={draft.level}
                            onChange={(e) =>
                              setFloorForms((prev) => ({
                                ...prev,
                                [building.id]: {
                                  ...draft,
                                  level: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          disabled={isAddingFloor}
                        >
                          <Plus className="size-3.5" />
                          <span>Add floor</span>
                        </Button>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={`Archive "${property.name}"?`}
        description="Archived properties retain full financial and stay history but cannot accept new allocations. Properties with active or reserved bed allocations cannot be archived."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setArchiveOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPendingTransition}
            onClick={handleArchive}
          >
            {isPendingTransition ? "Archiving..." : "Confirm archive"}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(editingBuilding)}
        onClose={() => setEditingBuilding(null)}
        title="Rename building"
      >
        {editingBuilding ? (
          <form onSubmit={handleRenameBuilding} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rename-building-input">Building name</Label>
              <Input
                id="rename-building-input"
                required
                value={editingBuilding.name}
                onChange={(e) =>
                  setEditingBuilding({
                    ...editingBuilding,
                    name: e.target.value,
                  })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingBuilding(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPendingTransition}>
                Save
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(editingFloor)}
        onClose={() => setEditingFloor(null)}
        title="Rename floor"
      >
        {editingFloor ? (
          <form onSubmit={handleRenameFloor} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rename-floor-input">Floor name</Label>
              <Input
                id="rename-floor-input"
                required
                value={editingFloor.name}
                onChange={(e) =>
                  setEditingFloor({ ...editingFloor, name: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingFloor(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPendingTransition}>
                Save
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}
