"use client";

import { AccommodationMode } from "@prisma/client";
import { useActionState, useState } from "react";
import {
  updateOrganizationAction,
  type ActionFeedback,
} from "@/app/actions/organizations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";

interface OrganizationSettingsFormProps {
  initialName: string;
  initialMode: AccommodationMode;
  initialTimezone: string;
}

const INITIAL_STATE: ActionFeedback = {};

export function OrganizationSettingsForm({
  initialName,
  initialMode,
  initialTimezone,
}: OrganizationSettingsFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateOrganizationAction,
    INITIAL_STATE,
  );
  const [name, setName] = useState(initialName);
  const [mode, setMode] = useState<AccommodationMode>(initialMode);
  const [timezone, setTimezone] = useState(initialTimezone);

  return (
    <form action={formAction} className="space-y-4">
      <ToastBanner status={state.status} message={state.message} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="org-name">Organization name</Label>
          <Input
            id="org-name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="org-mode">Accommodation mode</Label>
          <select
            id="org-mode"
            name="mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as AccommodationMode)}
            className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value={AccommodationMode.PG}>Paying Guest (PG)</option>
            <option value={AccommodationMode.PRIVATE_HOSTEL}>
              Private Hostel
            </option>
          </select>
        </div>
      </div>

      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="org-timezone">Timezone</Label>
        <Input
          id="org-timezone"
          name="timezone"
          required
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Save organization"}
      </Button>
    </form>
  );
}
