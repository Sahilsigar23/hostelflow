"use client";

import { Building2, MapPin, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import { createPropertyAction } from "@/app/actions/properties";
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

export interface PropertyCardItem {
  id: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  billingDay: number;
  noticePeriodDays: number;
  defaultDeposit: string;
  archivedAt: string | null;
  buildingsCount: number;
  roomsCount: number;
  bedsCount: number;
  residentsCount: number;
}

interface PropertiesViewProps {
  properties: PropertyCardItem[];
  isOwner: boolean;
}

const INITIAL_FEEDBACK: ActionFeedback = {};

export function PropertiesView({ properties, isOwner }: PropertiesViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [state, setState] = useState<ActionFeedback>({});
  const [isPending, startTransition] = useTransition();

  function handleCreateProperty(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createPropertyAction(INITIAL_FEEDBACK, fd);
      setState(res);
      if (res.status === "success") {
        setCreateOpen(false);
        setFormValues({
          name: "",
          addressLine: "",
          city: "",
          state: "",
          postalCode: "",
          billingDay: "1",
          noticePeriodDays: "30",
          defaultDeposit: "15000.00",
        });
        router.refresh();
      }
    });
  }

  const [formValues, setFormValues] = useState({
    name: "",
    addressLine: "",
    city: "",
    state: "",
    postalCode: "",
    billingDay: "1",
    noticePeriodDays: "30",
    defaultDeposit: "15000.00",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (!showArchived && p.archivedAt !== null) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q)
      );
    });
  }, [properties, search, showArchived]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Properties</h1>
          <p className="text-sm text-muted-foreground">
            Configure hostel and PG locations, billing policies, buildings, and
            floors.
          </p>
        </div>
        {isOwner ? (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            <span>Add property</span>
          </Button>
        ) : null}
      </div>

      <ToastBanner status={state.status} message={state.message} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by property name or city..."
            className="pl-9"
          />
        </div>
        {isOwner ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="size-4 rounded border-input"
            />
            <span>Show archived properties</span>
          </label>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Building2 className="mx-auto size-8 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium text-foreground">
              No matching properties found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust your search filter or add a new property.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((property) => (
            <Card key={property.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{property.name}</CardTitle>
                    <CardDescription className="mt-1 flex items-center gap-1.5 text-xs">
                      <MapPin className="size-3.5 shrink-0" />
                      <span>
                        {property.addressLine}, {property.city},{" "}
                        {property.state} {property.postalCode}
                      </span>
                    </CardDescription>
                  </div>
                  {property.archivedAt ? (
                    <Badge variant="warning">Archived</Badge>
                  ) : (
                    <Badge variant="success">Active</Badge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-4 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-center">
                  <div>
                    <p className="text-base font-semibold">
                      {property.buildingsCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Buildings
                    </p>
                  </div>
                  <div>
                    <p className="text-base font-semibold">
                      {property.roomsCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Rooms</p>
                  </div>
                  <div>
                    <p className="text-base font-semibold">
                      {property.bedsCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Beds</p>
                  </div>
                  <div>
                    <p className="text-base font-semibold">
                      {property.residentsCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Residents
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Billing day {property.billingDay} · Notice{" "}
                    {property.noticePeriodDays}d · Default deposit ₹
                    {property.defaultDeposit}
                  </span>
                  <Link
                    href={`/properties/${property.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Manage structure &amp; policies →
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add new property"
        description="Create a hostel or PG location within your organization."
      >
        <form onSubmit={handleCreateProperty} className="space-y-3">
          {state.status === "error" ? (
            <ToastBanner status="error" message={state.message} />
          ) : null}
          <div className="space-y-1">
            <Label htmlFor="prop-name">Property name</Label>
            <Input
              id="prop-name"
              name="name"
              required
              value={formValues.name}
              onChange={(e) =>
                setFormValues((v) => ({ ...v, name: e.target.value }))
              }
              placeholder="HSR Layout Girls PG"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="prop-address">Street address</Label>
            <Input
              id="prop-address"
              name="addressLine"
              required
              value={formValues.addressLine}
              onChange={(e) =>
                setFormValues((v) => ({ ...v, addressLine: e.target.value }))
              }
              placeholder="27th Main Road, Sector 1"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="prop-city">City</Label>
              <Input
                id="prop-city"
                name="city"
                required
                value={formValues.city}
                onChange={(e) =>
                  setFormValues((v) => ({ ...v, city: e.target.value }))
                }
                placeholder="Bengaluru"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prop-state">State</Label>
              <Input
                id="prop-state"
                name="state"
                required
                value={formValues.state}
                onChange={(e) =>
                  setFormValues((v) => ({ ...v, state: e.target.value }))
                }
                placeholder="Karnataka"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prop-postal">Postal code</Label>
              <Input
                id="prop-postal"
                name="postalCode"
                required
                value={formValues.postalCode}
                onChange={(e) =>
                  setFormValues((v) => ({ ...v, postalCode: e.target.value }))
                }
                placeholder="560102"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="prop-billing">Billing day (1–28)</Label>
              <Input
                id="prop-billing"
                name="billingDay"
                type="number"
                min={1}
                max={28}
                required
                value={formValues.billingDay}
                onChange={(e) =>
                  setFormValues((v) => ({ ...v, billingDay: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prop-notice">Notice period (days)</Label>
              <Input
                id="prop-notice"
                name="noticePeriodDays"
                type="number"
                min={0}
                max={90}
                required
                value={formValues.noticePeriodDays}
                onChange={(e) =>
                  setFormValues((v) => ({
                    ...v,
                    noticePeriodDays: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prop-deposit">Default deposit (₹)</Label>
              <Input
                id="prop-deposit"
                name="defaultDeposit"
                required
                value={formValues.defaultDeposit}
                onChange={(e) =>
                  setFormValues((v) => ({
                    ...v,
                    defaultDeposit: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Creating..." : "Create property"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
