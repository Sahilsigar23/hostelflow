"use client";

import { PlusCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createExpenseAction } from "@/app/actions/expenses";
import type { ActionFeedback } from "@/app/actions/organizations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";
import { formatINR } from "@/lib/money";

export interface ExpensePropertyOption {
  id: string;
  name: string;
}

export interface ExpenseRowItem {
  id: string;
  propertyId: string;
  propertyName: string;
  category: string;
  vendor: string;
  amount: string;
  spentOn: string;
  note: string | null;
  createdBy: string;
}

const EXPENSE_CATEGORIES = [
  "Utilities",
  "Housekeeping",
  "Repairs & Maintenance",
  "Internet & Cable",
  "Security",
  "Supplies",
  "Other",
];

interface ExpensesViewProps {
  canWrite: boolean;
  properties: ExpensePropertyOption[];
  expenses: ExpenseRowItem[];
}

export function ExpensesView({
  canWrite,
  properties,
  expenses,
}: ExpensesViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (propertyFilter !== "ALL" && e.propertyId !== propertyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.category.toLowerCase().includes(q) ||
        e.vendor.toLowerCase().includes(q) ||
        (e.note ?? "").toLowerCase().includes(q)
      );
    });
  }, [expenses, propertyFilter, search]);

  const filteredTotal = useMemo(() => {
    const total = filtered.reduce((sum, e) => sum + Number(e.amount), 0);
    return total.toFixed(2);
  }, [filtered]);

  function handleCreateExpense(formData: FormData) {
    setFeedback({});
    startTransition(async () => {
      const res = await createExpenseAction(formData);
      setFeedback(res);
      if (res.status === "success") {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Operating Expenses
          </h1>
          <p className="text-sm text-muted-foreground">
            Track property-level operating spend by category and vendor with
            immutable audit trails.
          </p>
        </div>

        {canWrite && properties.length > 0 ? (
          <Button onClick={() => setOpen(true)} size="sm">
            <PlusCircle className="mr-2 h-4 w-4" />
            Log Expense
          </Button>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Filtered Expense Entries</CardDescription>
            <CardTitle className="text-2xl">{filtered.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Operating Spend</CardDescription>
            <CardTitle className="text-2xl">
              {formatINR(filteredTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Expense Register</CardTitle>
              <CardDescription>
                Scoped to authorized properties within your organization.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Search expenses"
                  className="h-9 w-52 pl-8"
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Vendor, category, note"
                  value={search}
                />
              </div>
              <select
                aria-label="Filter expenses by property"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                onChange={(e) => setPropertyFilter(e.target.value)}
                value={propertyFilter}
              >
                <option value="ALL">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No property expenses logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Property</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Vendor &amp; Note</th>
                    <th className="py-2.5 pr-4">Logged By</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {exp.spentOn}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {exp.propertyName}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{exp.category}</Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium">{exp.vendor}</div>
                        {exp.note ? (
                          <div className="text-xs text-muted-foreground">
                            {exp.note}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {exp.createdBy}
                      </td>
                      <td className="py-2.5 text-right font-medium tabular-nums">
                        {formatINR(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        description="Record an operating expense against a specific property."
        onClose={() => setOpen(false)}
        open={open}
        title="Log Operating Expense"
      >
        <form action={handleCreateExpense} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exp-property">Property</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              defaultValue={properties[0]?.id}
              id="exp-property"
              name="propertyId"
              required
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="exp-cat">Category</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                defaultValue={EXPENSE_CATEGORIES[0]}
                id="exp-cat"
                name="category"
                required
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-date">Spent On</Label>
              <Input
                defaultValue={today}
                id="exp-date"
                name="spentOn"
                required
                type="date"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="exp-vendor">Vendor</Label>
              <Input
                id="exp-vendor"
                name="vendor"
                placeholder="BESCOM / CleanCrew"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-amount">Amount (INR)</Label>
              <Input
                id="exp-amount"
                name="amount"
                placeholder="4200.00"
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-note">Note (Optional)</Label>
            <Input
              id="exp-note"
              name="note"
              placeholder="Monthly electricity bill or repair receipt"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => setOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={isPending} type="submit">
              {isPending ? "Saving..." : "Save Expense"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
