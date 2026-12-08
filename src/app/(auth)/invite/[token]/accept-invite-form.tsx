"use client";

import { Building2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import { acceptInviteAction } from "@/app/actions/staff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";

interface AcceptInviteFormProps {
  token: string;
  email: string;
  role: string;
  organizationName: string;
  propertyNames: string[];
}

const INITIAL_STATE: ActionFeedback = {};

export function AcceptInviteForm({
  token,
  email,
  role,
  organizationName,
  propertyNames,
}: AcceptInviteFormProps) {
  const [state, formAction, isPending] = useActionState(
    acceptInviteAction,
    INITIAL_STATE,
  );
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div className="text-center lg:text-left">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/30">
            <Building2 className="size-4" />
          </span>
          <span className="font-heading text-xl">HostelFlow</span>
        </Link>
      </div>

      <Card className="overflow-hidden rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
        <CardHeader className="gap-2 pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl tracking-tight">
              Accept staff invitation
            </CardTitle>
            <Badge variant="outline">{role}</Badge>
          </div>
          <CardDescription>
            You have been invited to join <strong>{organizationName}</strong> (
            {email}).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Assigned properties:</p>
            <p className="mt-1">{propertyNames.join(", ")}</p>
          </div>

          <ToastBanner status={state.status} message={state.message} />

          <form action={formAction} className="space-y-4">
            <input type="hidden" name="token" value={token} />

            <div className="space-y-1.5">
              <Label htmlFor="invite-full-name">Full name</Label>
              <Input
                id="invite-full-name"
                name="fullName"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Deepak Sharma"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-password">Set password</Label>
              <Input
                id="invite-password"
                name="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "Activating account..." : "Accept & continue"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
