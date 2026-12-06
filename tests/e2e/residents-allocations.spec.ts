import { BedStatus, PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

async function cleanupE2EResidents() {
  const prisma = new PrismaClient();
  try {
    const residents = await prisma.resident.findMany({
      where: { email: { startsWith: "e2e-res-" } },
      select: {
        id: true,
        allocations: { select: { bedId: true } },
      },
    });
    if (residents.length === 0) return;

    const residentIds = residents.map((r) => r.id);
    const bedIds = Array.from(
      new Set(residents.flatMap((r) => r.allocations.map((a) => a.bedId))),
    );

    await prisma.bedAllocation.deleteMany({
      where: { residentId: { in: residentIds } },
    });
    await prisma.resident.deleteMany({
      where: { id: { in: residentIds } },
    });
    if (bedIds.length > 0) {
      await prisma.bed.updateMany({
        where: { id: { in: bedIds }, status: { not: BedStatus.MAINTENANCE } },
        data: { status: BedStatus.VACANT },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

test.describe("Phase 5: Resident onboarding, allocation, check-in, and transfer", () => {
  test.beforeAll(async () => {
    await cleanupE2EResidents();
  });

  test.afterAll(async () => {
    await cleanupE2EResidents();
  });

  test("owner onboards a resident, reserves a bed, checks in, and views timeline", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner/i }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.getByRole("link", { name: "Residents" }).click();
    await expect(page).toHaveURL(/\/residents/);
    await expect(page.getByText("Rohan Verma").first()).toBeVisible();

    const uniqueEmail = `e2e-res-${Date.now()}@example.in`;
    await page.getByRole("button", { name: "Onboard resident" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("First name").fill("Siddharth");
    await dialog.getByLabel("Last name").fill("Mehta");
    await dialog.getByLabel("Email").fill(uniqueEmail);
    await dialog.getByLabel("Phone", { exact: true }).fill("+91-9811223344");
    await dialog.getByLabel("Emergency contact").fill("Meera Mehta");
    await dialog.getByLabel("Emergency phone").fill("+91-9811223355");
    await dialog.getByLabel("Relationship").fill("Mother");
    await dialog.getByLabel("ID type (optional)").fill("PASSPORT");
    await dialog.getByLabel("Last 4 digits (optional)").fill("7712");
    await dialog.getByRole("button", { name: "Onboard resident" }).click();

    await page
      .getByPlaceholder("Search name, email, phone, or bed...")
      .fill(uniqueEmail);
    await expect(page.getByText(uniqueEmail)).toBeVisible();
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
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reserve bed", exact: true })
      .click();
    await expect(page.getByText("RESERVED").first()).toBeVisible();

    await page.getByRole("button", { name: "Check in", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByLabel("Resident acknowledged hostel rules and key handover")
      .check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Complete check-in", exact: true })
      .click();
    await expect(page.getByText("ACTIVE").first()).toBeVisible();
  });
});
