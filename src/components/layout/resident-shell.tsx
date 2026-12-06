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

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BedDouble className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  HostelFlow Resident
                </span>
                <Badge variant="outline">{residentStatus}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {organizationName} · {propertyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm font-medium text-foreground sm:inline">
              {residentName}
            </span>
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <nav
          aria-label="Resident navigation"
          className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 pb-2 sm:px-6"
        >
          {PORTAL_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;

            if (!item.ready) {
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground/70"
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
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">
        {children}
      </main>
    </div>
  );
}
