import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ExpensesView } from "@/components/finance/expenses-view";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ForbiddenError,
  getAuthenticatedUser,
  hasStaffCapability,
  resolveStaffContextForUser,
} from "@/lib/permissions";
import { listScopedExpenses } from "@/modules/expenses/service";

export const metadata: Metadata = {
  title: "Expenses | HostelFlow",
};

async function ExpensesContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  let data;
  try {
    ctx = await resolveStaffContextForUser(user, {
      capability: "expenses:read",
    });
    data = await listScopedExpenses(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Expense access required</CardTitle>
            <CardDescription>
              You do not have permission to view property expenses.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }
    throw err;
  }

  return (
    <ExpensesView
      canWrite={hasStaffCapability(ctx.role, "expenses:write")}
      expenses={data.expenses}
      properties={data.properties}
    />
  );
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading expenses...</div>
      }
    >
      <ExpensesContent />
    </Suspense>
  );
}
