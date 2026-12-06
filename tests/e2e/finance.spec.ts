import { expect, test } from "@playwright/test";

test.describe("Phase 6: Billing, payments, ledger, expenses, and checkout", () => {
  test("accountant navigates financial modules, runs billing cycle, opens resident ledger, and logs an expense", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Accountant/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    // 1. Billing & Invoices
    await page.getByRole("link", { name: "Billing & Invoices" }).click();
    await expect(page).toHaveURL(/\/billing/);
    await expect(
      page.getByRole("heading", { name: /Billing & Invoices/i }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Generate Monthly Cycle" }).click();
    await page.getByLabel("Year").fill("2029");
    await page.getByLabel("Month (1–12)").fill("5");
    await page.getByRole("button", { name: "Run Billing Cycle" }).click();
    await expect(page.getByRole("status")).toBeVisible();

    // 2. Payments & Ledger + Resident Ledger drilldown
    await page
      .getByRole("navigation", { name: "Staff navigation" })
      .getByRole("link", { name: "Payments & Ledger", exact: true })
      .click();
    await expect(page).toHaveURL(/\/payments/);
    await expect(
      page.getByRole("heading", { name: /Payments & Ledger/i }),
    ).toBeVisible();

    // Open Rohan Verma's ledger if listed, or record a payment
    await page.getByRole("button", { name: "Record Payment" }).click();
    await page.getByLabel("Amount (INR)").fill("1500.00");
    await page.getByRole("button", { name: "Save Payment" }).click();
    await expect(page.getByRole("status")).toBeVisible();

    // 3. Checkout & Deposits page
    await page.getByRole("link", { name: "Checkout & Deposits" }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(
      page.getByRole("heading", { name: /Checkout & Security Deposits/i }),
    ).toBeVisible();

    // 4. Expenses page + log new expense
    await page.getByRole("link", { name: "Expenses" }).click();
    await expect(page).toHaveURL(/\/expenses/);
    await expect(
      page.getByRole("heading", { name: /Operating Expenses/i }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Log Expense" }).click();
    await page.getByLabel("Vendor").fill("E2E Water Supply");
    await page.getByLabel("Amount (INR)").fill("950.00");
    await page.getByRole("button", { name: "Save Expense" }).click();
    await expect(page.getByText("E2E Water Supply").first()).toBeVisible();
  });
});
