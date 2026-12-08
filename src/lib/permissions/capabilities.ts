import { StaffRole } from "@prisma/client";

export type StaffCapability =
  | "org:manage"
  | "property:manage"
  | "staff:manage"
  | "rooms:read"
  | "rooms:write"
  | "residents:read"
  | "residents:write"
  | "allocations:write"
  | "billing:read"
  | "billing:write"
  | "payments:write"
  | "checkout:write"
  | "checkout:request"
  | "checkout:approve"
  | "expenses:read"
  | "expenses:write"
  | "maintenance:read"
  | "maintenance:write"
  | "announcements:write"
  | "reports:read";

const ROLE_CAPABILITIES: Record<StaffRole, ReadonlySet<StaffCapability>> = {
  OWNER: new Set<StaffCapability>([
    "org:manage",
    "property:manage",
    "staff:manage",
    "rooms:read",
    "rooms:write",
    "residents:read",
    "residents:write",
    "allocations:write",
    "billing:read",
    "billing:write",
    "payments:write",
    "checkout:write",
    "checkout:request",
    "checkout:approve",
    "expenses:read",
    "expenses:write",
    "maintenance:read",
    "maintenance:write",
    "announcements:write",
    "reports:read",
  ]),
  ADMINISTRATOR: new Set<StaffCapability>([
    "property:manage",
    "staff:manage",
    "rooms:read",
    "rooms:write",
    "residents:read",
    "residents:write",
    "allocations:write",
    "billing:read",
    "checkout:write",
    "checkout:request",
    "maintenance:read",
    "maintenance:write",
    "announcements:write",
    "reports:read",
  ]),
  ACCOUNTANT: new Set<StaffCapability>([
    "rooms:read",
    "residents:read",
    "billing:read",
    "billing:write",
    "payments:write",
    "checkout:write",
    "checkout:request",
    "checkout:approve",
    "expenses:read",
    "expenses:write",
    "reports:read",
  ]),
  MAINTENANCE: new Set<StaffCapability>([
    "rooms:read",
    "maintenance:read",
    "maintenance:write",
  ]),
};

export function hasStaffCapability(
  role: StaffRole,
  capability: StaffCapability,
): boolean {
  return ROLE_CAPABILITIES[role].has(capability);
}

export function getStaffCapabilities(role: StaffRole): StaffCapability[] {
  return Array.from(ROLE_CAPABILITIES[role]);
}
