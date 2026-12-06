import {
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getAuthenticatedUser, getUserAccessSummary } from "@/lib/permissions";

async function AuthenticatedStatusAction() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          href="/login"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90"
        >
          <span>Sign in</span>
          <ArrowRight className="size-4" />
        </Link>
        <Link
          href="/signup"
          className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-medium text-slate-800 shadow-2xs transition-colors hover:bg-slate-50"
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
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90"
      >
        <span>{targetLabel}</span>
        <ArrowRight className="size-4" />
      </Link>
      <span className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
        Signed in as <strong className="text-foreground">{user.email}</strong>
      </span>
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: BedDouble,
    title: "Atomic Bed Inventory",
    description:
      "Manage buildings, floors, rooms, and beds with PostgreSQL row locks preventing double bookings.",
  },
  {
    icon: Wallet,
    title: "Decimal INR Accounting",
    description:
      "Idempotent monthly rent cycles with mid-month proration, append-only ledgers, and deposit separation.",
  },
  {
    icon: ShieldCheck,
    title: "Multi-Property RBAC",
    description:
      "Strict tenant & property boundaries across Owner, Administrator, Accountant, Maintenance, and Residents.",
  },
  {
    icon: CreditCard,
    title: "Explicit Settlement & Refunds",
    description:
      "Track pending vs. confirmed collections, itemized exit deductions, and capped deposit refunds.",
  },
  {
    icon: Wrench,
    title: "Maintenance & Notices",
    description:
      "End-to-end complaint lifecycle with immutable event timelines and deduplicated resident alerts.",
  },
  {
    icon: Users,
    title: "Resident Self-Service Portal",
    description:
      "Dedicated portal for rent invoices, printable receipts, complaints, announcements, and ID status.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-emerald-900/50 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-white"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white ring-1 ring-emerald-400/35">
              <Building2 className="size-4" />
            </span>
            <span className="text-base">HostelFlow</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-emerald-100 md:flex">
            <a
              href="#capabilities"
              className="rounded-md px-2.5 py-1.5 transition-colors hover:bg-white/10 hover:text-white"
            >
              Capabilities
            </a>
            <Link
              href="/overview"
              className="rounded-md px-2.5 py-1.5 transition-colors hover:bg-white/10 hover:text-white"
            >
              Operations Console
            </Link>
            <Link
              href="/portal"
              className="rounded-md px-2.5 py-1.5 transition-colors hover:bg-white/10 hover:text-white"
            >
              Resident Portal
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-emerald-100 transition-colors hover:bg-white/10 hover:text-white"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-emerald-950 shadow-xs transition-colors hover:bg-emerald-50"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-border/70 bg-gradient-to-b from-accent/45 via-background to-background px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                <span className="size-1.5 rounded-full bg-primary" />
                Multi-Tenant Hostel &amp; PG Operations Platform
              </div>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                Operate every hostel &amp; PG from one auditable ledger.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                Unite bed inventory, row-locked resident allocations, prorated
                INR invoicing, security deposit escrow, maintenance SLAs, and
                resident self-service in one multi-property SaaS workspace.
              </p>

              <Suspense
                fallback={
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      href="/login"
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-medium text-primary-foreground"
                    >
                      <span>Sign in</span>
                      <ArrowRight className="size-4" />
                    </Link>
                  </div>
                }
              >
                <AuthenticatedStatusAction />
              </Suspense>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-primary" />
                  PostgreSQL &amp; Prisma ACID transactions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-primary" />5 seeded
                  demo roles ready to explore
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-border/90 bg-card shadow-xl">
                <div className="relative">
                  <Image
                    alt="Sunlit modern co-living hostel room and study space"
                    className="h-60 w-full object-cover sm:h-64"
                    height={540}
                    priority
                    src="/images/hero-hostel.jpg"
                    width={960}
                  />
                  <div className="absolute right-3 bottom-3 rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    Koramangala &amp; Indiranagar Residences
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between border-b border-border/70 pb-3">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Aarav Residency &middot; Live Snapshot
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        Portfolio Occupancy &amp; Ledger
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      Synced
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-muted/50 p-3.5">
                      <p className="text-[11px] text-muted-foreground">
                        Sellable Occupancy
                      </p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums">
                        91.7%
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-700">
                        BedAllocation verified
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-3.5">
                      <p className="text-[11px] text-muted-foreground">
                        Monthly Rent Collected
                      </p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums">
                        &#8377;1.42L
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Deposits escrowed separately
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
          id="capabilities"
        >
          <div className="grid items-center gap-8 rounded-2xl border border-border/80 bg-card p-6 shadow-xs lg:grid-cols-12">
            <div className="overflow-hidden rounded-xl border border-border/70 lg:col-span-5">
              <Image
                alt="Boutique hostel courtyard and reception pavilion"
                className="h-56 w-full object-cover"
                height={420}
                src="/images/courtyard-reception.jpg"
                width={560}
              />
            </div>
            <div className="lg:col-span-7">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Built for real hostel operations, not generic templates
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Every module enforces strict organization and property
                isolation, Decimal INR financial accounting, and atomic bed
                allocation integrity directly on PostgreSQL.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                  Owner &amp; Admin Console
                </span>
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                  Accountant Billing &amp; Checkout
                </span>
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                  Resident Self-Service Portal
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-border/80 bg-card p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-all hover:border-primary/40 hover:shadow-sm"
                >
                  <div className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon className="size-4" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
