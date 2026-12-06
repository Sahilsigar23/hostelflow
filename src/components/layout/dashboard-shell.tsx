"use client";

import { StaffRole } from "@prisma/client";
import {
  BarChart3,
  Building2,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  Menu,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  X,
  BedDouble,
  DoorOpen,
  Wallet,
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
            <Link
              href="/overview"
              className="text-base font-semibold tracking-tight text-foreground"
            >
              HostelFlow
            </Link>
            <p className="mt-0.5 text-xs font-medium text-muted-foreground">
              {organizationName}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="outline">{role}</Badge>
              <Badge variant="secondary">{planTier}</Badge>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="size-4" />
          </Button>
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
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted-foreground/70"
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
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="px-1">
          <p className="truncate text-xs font-medium text-foreground">
            {userName}
          </p>
          <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Mode: {organizationMode === "PRIVATE_HOSTEL" ? "Hostel" : "PG"} ·{" "}
            {scopedPropertyNames.length}{" "}
            {scopedPropertyNames.length === 1 ? "property" : "properties"}
          </p>
        </div>
        <SignOutButton />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-muted/30">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-border bg-sidebar shadow-lg">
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
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-xs lg:px-8">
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
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium text-foreground">
                {organizationName}
              </span>
              <span className="hidden text-muted-foreground sm:inline">·</span>
              <span className="hidden text-muted-foreground sm:inline">
                Scope:{" "}
                {scopedPropertyNames.join(", ") || "No properties assigned"}
              </span>
            </div>
          </div>
          <Badge variant="outline" className="hidden sm:inline-flex">
            {role}
          </Badge>
        </header>

        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
