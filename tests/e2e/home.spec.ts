import { expect, test } from "@playwright/test";

test("home page introduces HostelFlow and links to sign in and signup", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "HostelFlow" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create organization" }),
  ).toBeVisible();
});
