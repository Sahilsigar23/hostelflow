import { expect, test } from "@playwright/test";

test("home page names the product and says setup is in progress", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "HostelFlow" }),
  ).toBeVisible();
  await expect(page.getByText("Setup in progress")).toBeVisible();
});
