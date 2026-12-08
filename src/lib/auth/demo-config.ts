export interface DemoAccountOption {
  label: string;
  email: string;
  note: string;
}

const NON_PROD_DEMO_ACCOUNTS: DemoAccountOption[] = [
  {
    label: "Owner",
    email: "owner@aaravresidency.in",
    note: "Full portfolio (2 properties)",
  },
  {
    label: "Admin",
    email: "admin@aaravresidency.in",
    note: "Koramangala PG only",
  },
  {
    label: "Accountant",
    email: "accountant@aaravresidency.in",
    note: "Billing & ledger",
  },
  {
    label: "Maintenance",
    email: "maintenance@aaravresidency.in",
    note: "Assigned repairs only",
  },
  {
    label: "Resident",
    email: "resident1@aaravresidency.in",
    note: "Self-service portal",
  },
];

export function resolveDemoLoginConfig(): {
  demoAccounts?: DemoAccountOption[];
  demoPassword?: string;
} {
  const enabled =
    process.env.NODE_ENV !== "production" &&
    process.env.ENABLE_DEMO_LOGIN === "true";

  if (!enabled) {
    return {};
  }

  return {
    demoAccounts: NON_PROD_DEMO_ACCOUNTS,
    demoPassword: process.env.SEED_DEMO_PASSWORD?.trim() || "HfDemo!2026#Sep9",
  };
}
