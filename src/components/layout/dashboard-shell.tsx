"use client";

import { StaffRole } from "@prisma/client";
import {
  BarChart3,
  BedDouble,
  Building2,
  CreditCard,
  DoorOpen,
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
  group: "operations" | "finance" | "admin";
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/overview",
    label: "Overview",
    icon: LayoutDashboard,
    group: "operations",
  },
  {
    href: "/properties",
    label: "Properties",
    capability: "property:manage",
    icon: Building2,
    group: "operations",
  },
  {
    href: "/rooms",
    label: "Rooms & Beds",
    capability: "rooms:read",
    icon: BedDouble,
    group: "operations",
  },
  {
    href: "/residents",
    label: "Residents",
    capability: "residents:read",
    icon: Users,
    group: "operations",
  },
  {
    href: "/maintenance",
    label: "Maintenance",
    capability: "maintenance:read",
    icon: Wrench,
    group: "operations",
  },
  {
    href: "/billing",
    label: "Billing & Invoices",
    capability: "billing:read",
    icon: Receipt,
    group: "finance",
  },
  {
    href: "/payments",
    label: "Payments & Ledger",
    capability: "billing:read",
    icon: CreditCard,
    group: "finance",
  },
  {
    href: "/checkout",
    label: "Checkout & Deposits",
    capability: "billing:read",
    icon: DoorOpen,
    group: "finance",
  },
  {
    href: "/expenses",
    label: "Expenses",
    capability: "expenses:read",
    icon: Wallet,
    group: "finance",
  },
  {
    href: "/announcements",
    label: "Announcements",
    capability: "announcements:write",
    icon: Megaphone,
    group: "admin",
  },
  {
    href: "/reports",
    label: "Reports & Exports",
    capability: "reports:read",
    icon: BarChart3,
    group: "admin",
  },
  {
    href: "/staff",
    label: "Staff & Access",
    capability: "staff:manage",
    icon: ShieldCheck,
    group: "admin",
  },
  {
    href: "/settings",
    label: "Organization",
    capability: "org:manage",
    icon: Settings,
    group: "admin",
  },
];

const GROUP_LABELS: Array<{
  key: NavItem["group"];
  label: string;
}> = [
  { key: "operations", label: "Operations" },
  { key: "finance", label: "Finance & Exit" },
  { key: "admin", label: "Control & Reports" },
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

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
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
  const currentNav = visibleItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const CurrentIcon = currentNav?.icon ?? LayoutDashboard;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-950 text-slate-100">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-emerald-900/50 bg-emerald-950/70 px-4">
          <Link
            href="/overview"
            className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-white"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <Building2 className="size-4" />
            </span>
            <span>HostelFlow</span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-emerald-100 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="border-b border-slate-800/80 bg-slate-900/60 px-4 py-3">
          <p className="truncate text-xs font-medium text-slate-200">
            {organizationName}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className="border-emerald-500/35 bg-emerald-500/15 text-[10px] font-semibold text-emerald-200"
            >
              {role}
            </Badge>
            <Badge
              variant="secondary"
              className="border border-slate-700 bg-slate-800 text-[10px] text-slate-200"
            >
              {planTier}
            </Badge>
          </div>
        </div>

        <nav aria-label="Staff navigation" className="space-y-4 p-3">
          {GROUP_LABELS.map((group) => {
            const items = visibleItems.filter((i) => i.group === group.key);
            if (items.length === 0) return null;
            return (
              <div className="space-y-1" key={group.key}>
                <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-400/80">
                  {group.label}
                </p>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-all",
                        active
                          ? "bg-emerald-600 text-white shadow-xs font-semibold"
                          : "text-slate-300 hover:bg-emerald-950/70 hover:text-white",
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-slate-800 p-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
            {getInitials(userName, userEmail)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {userName}
            </p>
            <p className="truncate text-[11px] text-slate-300">{userEmail}</p>
            <p className="mt-0.5 text-[10px] text-emerald-300/80">
              Mode: {organizationMode === "PRIVATE_HOSTEL" ? "Hostel" : "PG"} ·{" "}
              {scopedPropertyNames.length}{" "}
              {scopedPropertyNames.length === 1 ? "property" : "properties"}
            </p>
          </div>
        </div>
        <SignOutButton className="text-slate-300 hover:bg-emerald-950/70 hover:text-white" />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-slate-800 bg-slate-950 lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 overflow-y-auto border-r border-slate-800 bg-slate-950 shadow-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="flex-1 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-emerald-900/60 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white shadow-sm">
          <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-white hover:bg-white/15 hover:text-white lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu className="size-4" />
              </Button>
              <span className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-emerald-200 ring-1 ring-white/15 sm:flex">
                <CurrentIcon className="size-4" />
              </span>
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="truncate text-sm font-semibold text-white sm:text-base">
                  {currentNav?.label ?? organizationName}
                </span>
                <span className="hidden text-emerald-300/50 sm:inline">/</span>
                <span className="hidden truncate rounded-md bg-white/10 px-2.5 py-0.5 text-xs font-medium text-emerald-100 sm:inline-flex">
                  {organizationName}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="hidden max-w-xs truncate rounded-full border border-emerald-400/25 bg-emerald-950/60 px-3 py-1 text-xs font-medium text-emerald-100 md:inline-flex">
                Scope:{" "}
                {scopedPropertyNames.join(", ") || "No properties assigned"}
              </span>
              <Badge className="hidden border-transparent bg-white text-emerald-950 font-semibold shadow-2xs sm:inline-flex">
                {role}
              </Badge>
            </div>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
