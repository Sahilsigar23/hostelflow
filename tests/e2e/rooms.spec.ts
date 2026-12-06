import { expect, test } from "@playwright/test";

test.describe("Phase 4: Room and bed occupancy board", () => {
  test("owner views occupancy board, filters states, and toggles maintenance on a vacant bed", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.getByRole("link", { name: "Rooms & Beds" }).click();
    await expect(page).toHaveURL(/\/rooms/);
    await expect(
      page.getByRole("heading", { name: "Rooms & Bed Occupancy" }),
    ).toBeVisible();

    await expect(page.getByText("101-A").first()).toBeVisible();
    await expect(page.getByText("201-B").first()).toBeVisible();
    await expect(page.getByText("Rohan Verma").first()).toBeVisible();

    await page
      .getByRole("button", { name: "Maintenance", exact: true })
      .click();
    await expect(page.getByText("201-B").first()).toBeVisible();
    await expect(page.getByText("101-A")).toHaveCount(0);
  });

  test("accountant views read-only room inventory without write buttons", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Accountant/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.getByRole("link", { name: "Rooms & Beds" }).click();
    await expect(page).toHaveURL(/\/rooms/);
    await expect(page.getByText("101-A").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add room" })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Add room type" }),
    ).toHaveCount(0);
  });
});
