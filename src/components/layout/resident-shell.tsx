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
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[0_8px_32px_-20px_oklch(0_0_0/0.45)]">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-4 border-b border-sidebar-border px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/portal"
              className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-sidebar-primary text-sidebar-primary-foreground shadow-lg shadow-black/15"
            >
              <BedDouble className="size-[18px]" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-heading text-base font-semibold tracking-tight text-sidebar-foreground sm:text-lg">
                  HostelFlow Resident
                </span>
                <Badge
                  variant="outline"
                  className="border-sidebar-border bg-sidebar-accent text-[11px] font-semibold text-sidebar-foreground"
                >
                  {residentStatus}
                </Badge>
              </div>
              <p className="truncate text-xs text-sidebar-foreground/65">
                {organizationName} &middot; {propertyName}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <span className="flex size-7 items-center justify-center rounded-full bg-sidebar-primary/20 text-[11px] font-bold text-sidebar-primary ring-1 ring-sidebar-primary/35">
                {initials || "RS"}
              </span>
              <span className="text-sm font-medium text-sidebar-foreground">
                {residentName}
              </span>
            </div>
            <div className="shrink-0">
              <SignOutButton className="w-auto px-3 text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground" />
            </div>
          </div>
        </div>

        <nav
          aria-label="Resident navigation"
          className="mx-auto flex h-12 w-full max-w-[1440px] items-center gap-1.5 overflow-x-auto px-4 sm:px-6 lg:px-8"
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
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-sidebar-foreground/45"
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
                prefetch={false}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-md shadow-black/10 ring-1 ring-sidebar-primary/20"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
