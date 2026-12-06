import { BedDouble, Building2, ShieldCheck, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

interface AuthSplitShellProps {
  children: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: BedDouble,
    title: "Atomic Bed Allocations",
    detail:
      "Row-locked bed holds, rules-verified check-ins, and zero double bookings.",
  },
  {
    icon: Wallet,
    title: "Decimal INR Ledger",
    detail:
      "Monthly cycle proration with security deposit liability kept separate from rent.",
  },
  {
    icon: ShieldCheck,
    title: "Tenant-Isolated RBAC",
    detail:
      "Dedicated workspaces for Owners, Admins, Accountants, Maintenance, and Residents.",
  },
];

export function AuthSplitShell({ children }: AuthSplitShellProps) {
  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-12">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-950 p-10 text-slate-100 lg:col-span-5 lg:flex xl:p-12">
        <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-white"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <Building2 className="size-4" />
            </span>
            <span>HostelFlow</span>
          </Link>

          <div className="mt-8 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-300">
              Commercial Hostel &amp; PG OS
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
              Precision operations for modern co-living &amp; student stays.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Switch effortlessly between portfolio KPIs, accountant ledgers,
              maintenance queues, and the resident self-service portal.
            </p>
          </div>

          <div className="mt-7 overflow-hidden rounded-2xl border border-white/15 shadow-xl">
            <Image
              alt="Sunlit modern student residence reception courtyard"
              className="h-44 w-full object-cover"
              height={420}
              priority
              src="/images/courtyard-reception.jpg"
              width={560}
            />
          </div>
        </div>

        <div className="relative z-10 space-y-5 pt-6">
          <div className="space-y-3.5 border-t border-white/10 pt-5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div className="flex items-start gap-3" key={item.title}>
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-500/20 text-teal-300">
                    <Icon className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {item.title}
                    </p>
                    <p className="text-xs leading-5 text-slate-300">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      <section className="flex min-w-0 items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        {children}
      </section>
    </main>
  );
}
