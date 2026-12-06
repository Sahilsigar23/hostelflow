import { expect, test } from "@playwright/test";

test.describe("Phase 7: Maintenance, Announcements, and Resident Self-Service Portal", () => {
  test("resident submits maintenance ticket and inspects payments, notices, and documents", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Resident/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/portal/);

    await expect(page.getByRole("heading", { name: /Welcome/i })).toBeVisible();

    // Payments & invoices tab
    await page.getByRole("link", { name: "Payments" }).click();
    await expect(page).toHaveURL(/\/portal\/payments/);
    await expect(
      page.getByRole("heading", { name: /My Invoices, Payments/i }),
    ).toBeVisible();

    // Maintenance requests tab -> submit a ticket
    await page.getByRole("link", { name: "Maintenance" }).click();
    await expect(page).toHaveURL(/\/portal\/complaints/);
    const subject = `E2E Corridor Light ${Date.now()}`;
    await page.getByRole("button", { name: "New Request" }).click();
    await page.getByLabel("Subject").fill(subject);
    await page
      .getByLabel("Description")
      .fill("Flickering LED panel outside room.");
    await page.getByRole("button", { name: "Submit Request" }).click();
    await expect(page.getByText(subject).first()).toBeVisible();

    // Notices tab
    await page.getByRole("link", { name: "Notices" }).click();
    await expect(page).toHaveURL(/\/portal\/notices/);
    await expect(
      page.getByRole("heading", { name: /Notices & Inbox Alerts/i }),
    ).toBeVisible();

    // Documents tab
    await page.getByRole("link", { name: "Documents" }).click();
    await expect(page).toHaveURL(/\/portal\/documents/);
    await expect(
      page.getByRole("heading", { name: /Documents, Agreement/i }),
    ).toBeVisible();
  });

  test("staff accesses Maintenance queue and Announcements notice board", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.getByRole("link", { name: "Maintenance" }).click();
    await expect(page).toHaveURL(/\/maintenance/);
    await expect(
      page.getByRole("heading", { name: /Maintenance & Complaints/i }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Announcements" }).click();
    await expect(page).toHaveURL(/\/announcements/);
    await expect(
      page.getByRole("heading", { name: /Announcements & Rent Reminders/i }),
    ).toBeVisible();
  });
});
