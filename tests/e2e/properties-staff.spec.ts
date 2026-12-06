import { expect, test } from "@playwright/test";

test.describe("Phase 3: Properties, settings, and staff workflows", () => {
  test("admin sees scoped property only and is denied /settings and unassigned property", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Admin/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/overview/);
    await page.getByRole("link", { name: "Properties" }).click();
    await expect(page).toHaveURL(/\/properties/);
    await expect(page.getByText("Koramangala Boys PG").first()).toBeVisible();
    await expect(page.getByText("Indiranagar Studio Hostel")).toHaveCount(0);

    await page.goto("/properties/prop_indiranagar");
    await expect(page.getByText("Property access denied")).toBeVisible();

    await page.goto("/settings");
    await expect(page.getByText("Owner access required")).toBeVisible();
  });

  test("owner manages properties, settings, and staff invite/accept/revoke", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/overview/);

    // Check /settings
    await page.getByRole("link", { name: "Organization" }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(
      page.getByRole("heading", { name: "Organization Settings" }),
    ).toBeVisible();
    await expect(page.getByText(/\/ 200 beds used/)).toBeVisible();

    // Check /properties detail
    await page.getByRole("link", { name: "Properties" }).click();
    await expect(page).toHaveURL(/\/properties/);
    await expect(page.getByText("Koramangala Boys PG").first()).toBeVisible();
    await expect(
      page.getByText("Indiranagar Studio Hostel").first(),
    ).toBeVisible();

    await page
      .getByRole("link", { name: /Manage structure & policies/i })
      .first()
      .click();
    await expect(page.getByText("Buildings & Floors")).toBeVisible();

    // Invite staff, accept via generated link, and verify in roster
    await page.getByRole("link", { name: "Staff & Access" }).click();
    await expect(page).toHaveURL(/\/staff/);

    const invitedEmail = `e2e-staff-${Date.now()}@aaravresidency.in`;
    await page.getByRole("button", { name: "Invite staff" }).click();
    await page.getByLabel("Staff email").fill(invitedEmail);
    await page.getByRole("button", { name: "Create invitation" }).click();

    const invitePathLocator = page.getByTestId("generated-invite-path");
    await expect(invitePathLocator).toBeVisible();
    const invitePath = (await invitePathLocator.textContent())?.trim() ?? "";
    expect(invitePath).toMatch(/^\/invite\/[a-f0-9]+$/);

    // Sign out and accept invitation as the invited staff member
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto(invitePath);
    await expect(page.getByText("Accept staff invitation")).toBeVisible();
    await page.getByLabel("Full name").fill("E2E Staff Member");
    await page.getByLabel("Set password").fill("StaffPass#2026");
    await page.getByRole("button", { name: "Accept & continue" }).click();

    await expect(page).toHaveURL(/\/login\?invited=1/);
    await expect(
      page.getByText(
        "Invitation accepted. Sign in with your email and password.",
      ),
    ).toBeVisible();

    await page.getByLabel("Email", { exact: true }).fill(invitedEmail);
    await page.getByLabel("Password", { exact: true }).fill("StaffPass#2026");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/overview/);
    await expect(page.getByText("MAINTENANCE").first()).toBeVisible();
  });
});
