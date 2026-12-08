import { expect, test } from "@playwright/test";

test.describe("Authentication and RBAC routing", () => {
  test("unauthenticated visitors to /overview and /portal redirect to /login", async ({
    page,
  }) => {
    await page.goto("/overview");
    await expect(page).toHaveURL(/\/login/, { timeout: 35_000 });

    await page.goto("/portal");
    await expect(page).toHaveURL(/\/login/, { timeout: 35_000 });
  });

  test("invalid credentials display an error and preserve email input", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("owner@aaravresidency.in");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByTestId("auth-error")).toContainText(
      "Invalid email or password.",
    );
    await expect(page.getByLabel("Email")).toHaveValue(
      "owner@aaravresidency.in",
    );
  });

  test("owner signs in to /overview, sees both properties, and signs out", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/overview/);
    await expect(
      page.getByRole("heading", { name: /Your hostel, at a glance\./i }),
    ).toBeVisible();
    await expect(page.getByText("Koramangala Boys PG").first()).toBeVisible();
    await expect(
      page.getByText("Indiranagar Studio Hostel").first(),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("resident signs in to /portal and is blocked from /overview", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Resident/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/portal/);
    await expect(
      page.getByRole("heading", { name: /Welcome, Rohan/i }),
    ).toBeVisible();
    await expect(page.getByText("101-A").first()).toBeVisible();

    await page.goto("/overview");
    await expect(page.getByText("Staff access required")).toBeVisible();
  });

  test("maintenance role sees scoped navigation without billing", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Maintenance/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/overview/);
    await expect(page.getByText("MAINTENANCE").first()).toBeVisible();
    await expect(page.getByText("Billing & Invoices")).toHaveCount(0);
    await expect(page.getByText("Staff & Access")).toHaveCount(0);
  });

  test("mobile viewport renders login and overview without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/login");
    const loginOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(loginOverflow).toBe(false);

    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    const overviewOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overviewOverflow).toBe(false);
  });
});
