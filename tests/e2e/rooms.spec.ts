import { expect, test } from "@playwright/test";
import { signInAsDemoRole } from "./helpers/auth";

test.describe("Phase 4: Room and bed occupancy board", () => {
  test("owner views occupancy board, filters states, and toggles maintenance on a vacant bed", async ({
    page,
  }) => {
    await signInAsDemoRole(page, "Owner", /\/overview/);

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
    await signInAsDemoRole(page, "Accountant", /\/overview/);

    await page.getByRole("link", { name: "Rooms & Beds" }).click();
    await expect(page).toHaveURL(/\/rooms/);
    await expect(page.getByText("101-A").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add room" })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Add room type" }),
    ).toHaveCount(0);
  });
});
