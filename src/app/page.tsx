import { ArrowRight, Building2, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getAuthenticatedUser, getUserAccessSummary } from "@/lib/permissions";

async function AuthenticatedStatusAction() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return (
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <span>Sign in</span>
          <ArrowRight className="size-4" />
        </Link>
        <Link
          href="/signup"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          Create organization
        </Link>
      </div>
    );
  }

  const access = await getUserAccessSummary(user);
  const targetHref = access.staffMembership ? "/overview" : "/portal";
  const targetLabel = access.staffMembership
    ? "Open Operations Dashboard"
    : "Open Resident Portal";

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <Link
        href={targetHref}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <span>{targetLabel}</span>
        <ArrowRight className="size-4" />
      </Link>
      <span className="text-xs text-muted-foreground">
        Signed in as {user.email}
      </span>
    </div>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 items-center bg-muted/20 px-6 py-16">
      <div className="mx-auto w-full max-w-3xl">
        <p className="text-sm font-medium tracking-wide text-primary">
          Hostel &amp; PG Operations Platform
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground">
          HostelFlow
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Multi-tenant accommodation management for owners, hostel staff, and
          residents — uniting bed inventory, resident onboarding, recurring INR
          billing, auditable ledgers, and maintenance workflows.
        </p>

        <Suspense
          fallback={
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/login"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground"
              >
                Sign in
              </Link>
            </div>
          }
        >
          <AuthenticatedStatusAction />
        </Suspense>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <Building2 className="size-5 text-primary" />
            <h2 className="mt-3 text-sm font-semibold">Multi-Property Scope</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Manage PGs and private hostels with building, floor, room, and
              sellable bed isolation.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="mt-3 text-sm font-semibold">Server-Enforced RBAC</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Dedicated permissions for owners, administrators, accountants,
              maintenance staff, and residents.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Wallet className="size-5 text-primary" />
            <h2 className="mt-3 text-sm font-semibold">Auditable Finances</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Decimal INR accounting, append-only resident ledgers, and
              deposit-separated settlements.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
