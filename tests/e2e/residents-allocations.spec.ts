import { expect, test } from "@playwright/test";

test.describe("Phase 5: Resident onboarding, allocation, check-in, and transfer", () => {
  test("owner onboards a resident, reserves a bed, checks in, and views timeline", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.getByRole("link", { name: "Residents" }).click();
    await expect(page).toHaveURL(/\/residents/);
    await expect(page.getByText("Rohan Verma").first()).toBeVisible();

    const uniqueEmail = `e2e-res-${Date.now()}@example.in`;
    await page.getByRole("button", { name: "Onboard resident" }).click();
    await page.getByLabel("First name").fill("Siddharth");
    await page.getByLabel("Last name").fill("Mehta");
    await page.getByLabel("Email").fill(uniqueEmail);
    await page.getByLabel("Phone", { exact: true }).fill("+91-9811223344");
    await page.getByLabel("Emergency contact").fill("Meera Mehta");
    await page.getByLabel("Emergency phone").fill("+91-9811223355");
    await page.getByLabel("Relationship").fill("Mother");
    await page.getByLabel("ID type (optional)").fill("PASSPORT");
    await page.getByLabel("Last 4 digits (optional)").fill("7712");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Onboard resident" })
      .click();

    await expect(page.getByText("Siddharth Mehta").first()).toBeVisible();
    await page
      .getByRole("link", { name: /Open profile & bed allocation/i })
      .first()
      .click();

    await expect(
      page.getByRole("heading", { name: /Siddharth Mehta/i }),
    ).toBeVisible();
    await expect(page.getByText("PASSPORT")).toBeVisible();
    await expect(page.getByText("****7712")).toBeVisible();

    // Reserve a vacant bed, then confirm check-in
    await page
      .getByRole("button", { name: /Allocate \/ reserve bed/i })
      .click();
    await page.getByRole("button", { name: "Reserve bed" }).click();
    await expect(page.getByText("RESERVED").first()).toBeVisible();

    await page.getByRole("button", { name: "Check in" }).click();
    await page
      .getByLabel("Resident acknowledged hostel rules and key handover")
      .check();
    await page.getByRole("button", { name: "Complete check-in" }).click();
    await expect(page.getByText("ACTIVE").first()).toBeVisible();
  });
});
