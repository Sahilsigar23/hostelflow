"use client";

import { Building2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signupAction, type AuthActionState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INITIAL_STATE: AuthActionState = {};

export function SignupForm() {
  const [state, formAction, isPending] = useActionState(
    signupAction,
    INITIAL_STATE,
  );
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
    organizationName: "",
    mode: "PG",
    propertyName: "",
    city: "",
    state: "",
    postalCode: "",
  });

  function updateField(field: keyof typeof values, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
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
        <p className="mt-2 text-sm text-muted-foreground">
          Create your operator workspace and first property
        </p>
      </div>

      <Card className="overflow-hidden rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
        <CardHeader className="gap-2 pb-5">
          <CardTitle className="text-2xl tracking-tight">
            Create organization
          </CardTitle>
          <CardDescription>
            Register as an owner to manage properties, beds, residents, and
            billing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            {state.error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>{state.error}</span>
              </div>
            ) : null}

            <div className="flex items-center gap-3 pt-1">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                1
              </span>
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                Your account
              </span>
              <span className="h-px flex-1 bg-border/80" />
            </div>

            <div className="grid gap-4 min-[1000px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name</Label>
                <Input
                  id="fullName"
                  name="fullName"
                  required
                  value={values.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                  placeholder="Vikram Mehta"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.fullName?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.fullName[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Work email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={values.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="owner@yourhostel.in"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.email?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.email[0]}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                value={values.password}
                onChange={(e) => updateField("password", e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 bg-white"
              />
              {state.fieldErrors?.password?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.password[0]}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-amber-100 text-[11px] font-bold text-amber-800">
                2
              </span>
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                Your first property
              </span>
              <span className="h-px flex-1 bg-border/80" />
            </div>

            <div className="grid gap-4 min-[1000px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="organizationName">Organization name</Label>
                <Input
                  id="organizationName"
                  name="organizationName"
                  required
                  value={values.organizationName}
                  onChange={(e) =>
                    updateField("organizationName", e.target.value)
                  }
                  placeholder="Sunrise Living"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.organizationName?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.organizationName[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mode">Accommodation mode</Label>
                <select
                  id="mode"
                  name="mode"
                  value={values.mode}
                  onChange={(e) => updateField("mode", e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-1 text-sm shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="PG">Paying Guest (PG)</option>
                  <option value="PRIVATE_HOSTEL">Private Hostel</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="propertyName">First property name</Label>
              <Input
                id="propertyName"
                name="propertyName"
                required
                value={values.propertyName}
                onChange={(e) => updateField("propertyName", e.target.value)}
                placeholder="HSR Layout Wing A"
                className="h-10 bg-white"
              />
              {state.fieldErrors?.propertyName?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.propertyName[0]}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 min-[1000px]:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  name="city"
                  required
                  value={values.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="Bengaluru"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.city?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.city[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="state">State</Label>
                <Input
                  id="state"
                  name="state"
                  required
                  value={values.state}
                  onChange={(e) => updateField("state", e.target.value)}
                  placeholder="Karnataka"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.state?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.state[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="postalCode">Postal code</Label>
                <Input
                  id="postalCode"
                  name="postalCode"
                  required
                  value={values.postalCode}
                  onChange={(e) => updateField("postalCode", e.target.value)}
                  placeholder="560102"
                  className="h-10 bg-white"
                />
                {state.fieldErrors?.postalCode?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.postalCode[0]}
                  </p>
                ) : null}
              </div>
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-xl text-sm"
              disabled={isPending}
            >
              {isPending ? "Creating workspace..." : "Create organization"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-between border-t border-border pt-4 text-xs text-muted-foreground">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
