import { expect, type Page } from "@playwright/test";

export async function waitForLoginFormReady(page: Page) {
  await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({
    timeout: 20_000,
  });
}

export async function signInAsDemoRole(
  page: Page,
  roleLabel: "Owner" | "Admin" | "Accountant" | "Maintenance" | "Resident",
  expectedUrl: RegExp,
) {
  await page.goto("/login");
  await waitForLoginFormReady(page);
  await page.getByRole("button", { name: new RegExp(roleLabel, "i") }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 25_000 });
}

export async function signInWithCredentials(
  page: Page,
  email: string,
  password: string,
) {
  await waitForLoginFormReady(page);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
