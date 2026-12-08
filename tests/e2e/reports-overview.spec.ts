import { expect, test } from "@playwright/test";

test.describe("Phase 8: Live dashboard overview charts and reports CSV exports", () => {
  test("owner inspects Overview KPIs/charts, visits Reports, and downloads scoped CSV export", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await expect(page.getByText("Bed Occupancy by Property")).toBeVisible();
    await expect(
      page.getByText("Monthly Billed vs. Collected & Expenses"),
    ).toBeVisible();

    await page.getByRole("link", { name: "Reports & Exports" }).click();
    await expect(page).toHaveURL(/\/reports/);
    await expect(
      page.getByRole("heading", { name: /Reports & Exports/i }),
    ).toBeVisible();

    const csvResponse = await page.request.get("/api/exports/occupancy");
    expect(csvResponse.status()).toBe(200);
    expect(csvResponse.headers()["content-type"]).toContain("text/csv");
    const body = await csvResponse.text();
    expect(body).toContain("Property,Building,Floor,Room");

    const xlsxResponse = await page.request.get(
      "/api/exports/occupancy?format=xlsx",
    );
    expect(xlsxResponse.status()).toBe(200);
    expect(xlsxResponse.headers()["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const pdfResponse = await page.request.get(
      "/api/exports/occupancy?format=pdf",
    );
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toContain("application/pdf");

    await page.getByRole("link", { name: "Bulk CSV Import" }).click();
    await expect(page).toHaveURL(/\/imports/);
    await expect(
      page.getByRole("heading", { name: /Bulk CSV Import/i }),
    ).toBeVisible();
    const tplRes = await page.request.get("/api/imports/template");
    expect(tplRes.status()).toBe(200);
    expect(await tplRes.text()).toContain("openingBalanceEffectiveDate");
  });
});
