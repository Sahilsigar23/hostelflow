"use client";

import {
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { loginAction, type AuthActionState } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

const DEMO_ACCOUNTS = [
  {
    label: "Owner",
    email: "owner@aaravresidency.in",
    note: "Full portfolio (2 properties)",
    badge: "FULL",
  },
  {
    label: "Admin",
    email: "admin@aaravresidency.in",
    note: "Koramangala PG only",
    badge: "SCOPED",
  },
  {
    label: "Accountant",
    email: "accountant@aaravresidency.in",
    note: "Billing & ledger",
    badge: "FINANCE",
  },
  {
    label: "Maintenance",
    email: "maintenance@aaravresidency.in",
    note: "Assigned repairs only",
    badge: "OPS",
  },
  {
    label: "Resident",
    email: "resident1@aaravresidency.in",
    note: "Self-service portal",
    badge: "PORTAL",
  },
];

const INITIAL_STATE: AuthActionState = {};

function InvitedNotice() {
  const searchParams = useSearchParams();
  if (searchParams.get("invited") !== "1") return null;
  return (
    <div
      role="status"
      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-200"
    >
      Invitation accepted. Sign in with your email and password.
    </div>
  );
}

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    INITIAL_STATE,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("HostelFlow#2026");
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div className="text-center lg:text-left">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground lg:hidden"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="size-4" />
          </span>
          <span>HostelFlow</span>
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground lg:mt-0">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in to your hostel operations workspace or resident portal.
        </p>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle>Sign in</CardTitle>
          <CardDescription>
            Enter your email and password to continue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <Suspense fallback={null}>
              <InvitedNotice />
            </Suspense>
            {state.error ? (
              <div
                role="alert"
                data-testid="auth-error"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>{state.error}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@hostel.in"
              />
              {state.fieldErrors?.email?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.email[0]}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Conceal passphrase" : "Reveal passphrase"
                  }
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {state.fieldErrors?.password?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.password[0]}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="h-10 w-full" disabled={isPending}>
              {isPending ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-between border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>New hostel operator?</span>
          <Link
            href="/signup"
            className="font-medium text-primary hover:underline"
          >
            Create organization
          </Link>
        </CardFooter>
      </Card>

      <Card className="border-dashed bg-muted/35">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <KeyRound className="size-3.5" />
              </span>
              <CardTitle className="text-sm">Demo role quick-fill</CardTitle>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Aarav Residency
            </span>
          </div>
          <CardDescription className="text-xs">
            Select any seeded role below to autofill credentials, then click
            Sign in.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((account) => {
            const selected = email === account.email;
            return (
              <button
                key={account.email}
                type="button"
                onClick={() => fillDemo(account.email)}
                className={cn(
                  "flex flex-col rounded-xl border bg-background px-3 py-2.5 text-left transition-all",
                  selected
                    ? "border-primary bg-accent/60 ring-1 ring-primary/30"
                    : "border-border hover:border-primary/40 hover:bg-muted/50",
                )}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-foreground">
                    {account.label}
                  </span>
                  {selected ? (
                    <Check className="size-3.5 text-primary" />
                  ) : (
                    <Badge
                      className="px-1.5 py-0 text-[9px]"
                      variant="secondary"
                    >
                      {account.badge}
                    </Badge>
                  )}
                </div>
                <span className="mt-0.5 text-[11px] text-muted-foreground">
                  {account.note}
                </span>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
