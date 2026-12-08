"use client";

import { useActionState, useState } from "react";
import {
  resendVerificationAction,
  type AuthActionState,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INITIAL_STATE: AuthActionState = {};

export function ResendVerificationForm({
  initialEmail,
}: {
  initialEmail?: string;
}) {
  const [state, formAction, isPending] = useActionState(
    resendVerificationAction,
    INITIAL_STATE,
  );
  const [email, setEmail] = useState(initialEmail ?? "");

  return (
    <form action={formAction} className="space-y-3">
      {state.error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <p>{state.success}</p>
          {state.previewUrl ? (
            <p className="break-all">
              Dev verification link:{" "}
              <a className="font-medium underline" href={state.previewUrl}>
                {state.previewUrl}
              </a>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor="resend-email">Email address</Label>
        <Input
          id="resend-email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="owner@yourhostel.in"
        />
      </div>
      <Button
        type="submit"
        variant="outline"
        className="w-full"
        disabled={isPending}
      >
        {isPending ? "Sending..." : "Resend verification email"}
      </Button>
    </form>
  );
}
