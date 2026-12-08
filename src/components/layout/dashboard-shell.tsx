"use client";

import { StaffRole } from "@prisma/client";
import {
  BarChart3,
  BedDouble,
  Building2,
  CreditCard,
  DoorOpen,
  FileUp,
  LayoutDashboard,
  Megaphone,
  Menu,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  hasStaffCapability,
  type StaffCapability,
} from "@/lib/permissions/capabilities";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  capability?: StaffCapability;
  icon: typeof LayoutDashboard;
  phaseNote?: string;
}

const READY_ROUTES = new Set([
  "/overview",
  "/properties",
  "/rooms",
  "/residents",
  "/imports",
  "/billing",
  "/payments",
  "/checkout",
  "/expenses",
  "/maintenance",
  "/announcements",
  "/reports",
  "/staff",
  "/settings",
]);

const NAV_ITEMS: NavItem[] = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  {
    href: "/properties",
    label: "Properties",
    capability: "property:manage",
    icon: Building2,
  },
  {
    href: "/rooms",
    label: "Rooms & Beds",
    capability: "rooms:read",
    icon: BedDouble,
  },
  {
    href: "/residents",
    label: "Residents",
    capability: "residents:read",
    icon: Users,
  },
  {
    href: "/imports",
    label: "Bulk CSV Import",
    capability: "residents:write",
    icon: FileUp,
  },
  {
    href: "/billing",
    label: "Billing & Invoices",
    capability: "billing:read",
    icon: Receipt,
  },
  {
    href: "/payments",
    label: "Payments & Ledger",
    capability: "billing:read",
    icon: CreditCard,
  },
  {
    href: "/checkout",
    label: "Checkout & Deposits",
    capability: "billing:read",
    icon: DoorOpen,
  },
  {
    href: "/expenses",
    label: "Expenses",
    capability: "expenses:read",
    icon: Wallet,
  },
  {
    href: "/maintenance",
    label: "Maintenance",
    capability: "maintenance:read",
    icon: Wrench,
  },
  {
    href: "/announcements",
    label: "Announcements",
    capability: "announcements:write",
    icon: Megaphone,
  },
  {
    href: "/reports",
    label: "Reports & Exports",
    capability: "reports:read",
    icon: BarChart3,
  },
  {
    href: "/staff",
    label: "Staff & Access",
    capability: "staff:manage",
    icon: ShieldCheck,
  },
  {
    href: "/settings",
    label: "Organization",
    capability: "org:manage",
    icon: Settings,
  },
];

interface DashboardShellProps {
  organizationName: string;
  organizationMode: string;
  planTier: string;
  role: StaffRole;
  userName: string;
  userEmail: string;
  scopedPropertyNames: string[];
  children: ReactNode;
}

export function DashboardShell({
  organizationName,
  organizationMode,
  planTier,
  role,
  userName,
  userEmail,
  scopedPropertyNames,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.capability || hasStaffCapability(role, item.capability),
  );

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-sidebar p-4 text-sidebar-foreground">
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-2 px-1">
          <div>
            <Link href="/overview" className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-sidebar-primary text-sidebar-primary-foreground shadow-lg shadow-black/15">
                <BedDouble className="size-[18px]" />
              </span>
              <span>
                <span className="block font-heading text-lg font-semibold tracking-tight text-sidebar-foreground">
                  HostelFlow
                </span>
                <span className="mt-0.5 block max-w-40 truncate text-xs font-medium text-sidebar-foreground/60">
                  {organizationName}
                </span>
              </span>
            </Link>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge
                variant="outline"
                className="bg-sidebar-accent text-sidebar-foreground"
              >
                {role}
              </Badge>
              <Badge variant="secondary">{planTier}</Badge>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="px-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-foreground/40">
          Workspace
        </div>
        <nav aria-label="Staff navigation" className="space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const isReady = READY_ROUTES.has(item.href);

            if (!isReady) {
              return (
                <div
                  key={item.href}
                  aria-disabled="true"
                  className="flex items-center justify-between rounded-xl px-2.5 py-2 text-sm text-sidebar-foreground/45"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-[11px] font-medium">
                    {item.phaseNote}
                  </span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-md shadow-black/10 ring-1 ring-sidebar-primary/20"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                )}
              >
                <Icon className="size-[17px] shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-sidebar-border pt-4">
        <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary/15 text-xs font-bold text-sidebar-primary">
              {userName
                .split(/\s+/)
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-sidebar-foreground">
                {userName}
              </p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">
                {userEmail}
              </p>
            </div>
          </div>
          <p className="mt-3 border-t border-sidebar-border pt-2.5 text-[11px] text-sidebar-foreground/55">
            {organizationMode === "PRIVATE_HOSTEL" ? "Hostel" : "PG"} ·{" "}
            {scopedPropertyNames.length}{" "}
            {scopedPropertyNames.length === 1 ? "property" : "properties"}
          </p>
        </div>
        <SignOutButton className="text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground" />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-72 shrink-0 border-r border-sidebar-border bg-sidebar shadow-[8px_0_32px_-28px_oklch(0_0_0/0.55)] lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 border-r border-sidebar-border bg-sidebar shadow-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-background/80 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0 text-sm">
              <span className="block truncate font-semibold text-foreground">
                {organizationName}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">
                {scopedPropertyNames.join(", ") || "No properties assigned"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1 text-[11px] font-medium text-emerald-700 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Workspace
            </span>
            <Badge variant="outline" className="hidden sm:inline-flex">
              {role}
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
