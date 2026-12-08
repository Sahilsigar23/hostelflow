"use client";

import { Building2, KeyRound, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useActionState,
  useState,
  useSyncExternalStore,
} from "react";
import { loginAction, type AuthActionState } from "@/app/actions/auth";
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

import type { DemoAccountOption } from "@/lib/auth/demo-config";

interface LoginFormProps {
  demoAccounts?: DemoAccountOption[];
  demoPassword?: string;
}

const INITIAL_STATE: AuthActionState = {};
const emptySubscribe = () => () => {};

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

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

export function LoginForm({ demoAccounts, demoPassword }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    INITIAL_STATE,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const isHydrated = useIsHydrated();

  function fillDemo(demoEmail: string) {
    if (!demoPassword) return;
    setEmail(demoEmail);
    setPassword(demoPassword);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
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
          Sign in to your hostel operations or resident portal
        </p>
      </div>

      <Card className="overflow-hidden rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
        <CardHeader className="gap-2 pb-5">
          <CardTitle className="text-2xl tracking-tight">Sign in</CardTitle>
          <CardDescription>
            Enter your email and password to continue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            action={formAction}
            data-hydrated={isHydrated ? "true" : "false"}
            className="space-y-4"
          >
            <Suspense fallback={null}>
              <InvitedNotice />
            </Suspense>
            {state.error ? (
              <div
                role="alert"
                data-testid="auth-error"
                className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{state.error}</span>
                </div>
                {state.unverifiedEmail ? (
                  <Link
                    href={`/verify-email?pending=1&email=${encodeURIComponent(state.unverifiedEmail)}`}
                    className="ml-6 text-xs font-semibold underline"
                  >
                    Resend verification email
                  </Link>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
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
                className="h-11 bg-white"
              />
              {state.fieldErrors?.email?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.email[0]}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="h-11 bg-white"
              />
              {state.fieldErrors?.password?.[0] ? (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.password[0]}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-xl text-sm"
              disabled={!isHydrated || isPending}
            >
              {isPending ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-between border-t border-border pt-4 text-xs text-muted-foreground">
          <span>New hostel operator?</span>
          <Link
            href="/signup"
            className="font-medium text-primary hover:underline"
          >
            Create organization
          </Link>
        </CardFooter>
      </Card>

      {demoAccounts && demoAccounts.length > 0 && demoPassword ? (
        <Card className="rounded-[1.5rem] border-border/70 bg-white/70 shadow-md shadow-[#242343]/5">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              <CardTitle className="text-sm">Demo accounts</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Click a role below to fill credentials for Aarav Residency (local
              non-production demo data).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                disabled={!isHydrated || isPending}
                onClick={() => fillDemo(account.email)}
                className="flex min-h-14 flex-col justify-center rounded-xl border border-border/70 bg-white/80 px-3 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:bg-primary/[0.04] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="text-xs font-semibold text-foreground">
                  {account.label}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {account.note}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
