"use client";

import {
  BedDouble,
  CreditCard,
  FileText,
  Home,
  Megaphone,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ResidentShellProps {
  organizationName: string;
  propertyName: string;
  residentName: string;
  residentStatus: string;
  children: ReactNode;
}

interface PortalNavItem {
  href: string;
  label: string;
  icon: typeof Home;
  ready: boolean;
  phase?: string;
}

const PORTAL_NAV: PortalNavItem[] = [
  { href: "/portal", label: "Home", icon: Home, ready: true },
  {
    href: "/portal/payments",
    label: "Payments",
    icon: CreditCard,
    ready: true,
  },
  {
    href: "/portal/complaints",
    label: "Maintenance",
    icon: Wrench,
    ready: true,
  },
  {
    href: "/portal/notices",
    label: "Notices",
    icon: Megaphone,
    ready: true,
  },
  {
    href: "/portal/documents",
    label: "Documents",
    icon: FileText,
    ready: true,
  },
];

export function ResidentShell({
  organizationName,
  propertyName,
  residentName,
  residentStatus,
  children,
}: ResidentShellProps) {
  const pathname = usePathname();
  const initials = residentName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white shadow-sm">
        <div className="flex h-16 w-full items-center justify-between gap-4 border-b border-white/10 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35">
              <BedDouble className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
                  HostelFlow Resident
                </span>
                <Badge className="border-emerald-400/35 bg-emerald-500/20 text-[11px] font-semibold text-emerald-100">
                  {residentStatus}
                </Badge>
              </div>
              <p className="truncate text-xs text-emerald-100/80">
                {organizationName} &middot; {propertyName}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/25 text-[11px] font-semibold text-emerald-100 ring-1 ring-emerald-400/35">
                {initials || "RS"}
              </span>
              <span className="text-sm font-medium text-white">
                {residentName}
              </span>
            </div>
            <div className="shrink-0">
              <SignOutButton className="w-auto px-3 text-emerald-100 hover:bg-white/10 hover:text-white" />
            </div>
          </div>
        </div>

        <nav
          aria-label="Resident navigation"
          className="flex h-12 w-full items-center gap-1.5 overflow-x-auto bg-slate-950/35 px-4 sm:px-6 lg:px-8"
        >
          {PORTAL_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/portal" && pathname.startsWith(`${item.href}/`));

            if (!item.ready) {
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white/50"
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                  <span className="text-[10px]">({item.phase})</span>
                </span>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-medium transition-all",
                  active
                    ? "bg-white text-emerald-950 font-semibold shadow-2xs"
                    : "text-emerald-100/90 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
