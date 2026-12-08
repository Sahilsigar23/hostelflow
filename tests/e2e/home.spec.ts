import { expect, test } from "@playwright/test";

test("home page introduces HostelFlow and links to sign in and signup", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Make room\s*for\s*better\s*living\./i,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Sign in" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Start your workspace" }).first(),
  ).toBeVisible();
});
