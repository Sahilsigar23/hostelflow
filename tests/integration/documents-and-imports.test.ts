import { BedStatus, BulkImportStatus } from "@prisma/client";
import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  ForbiddenError,
  NotFoundError,
  resolveResidentContextForUser,
  resolveStaffContextForUser,
} from "@/lib/permissions/guards";
import {
  executeBulkImportCsv,
  getBulkImportBatchReportCsv,
  getBulkImportTemplateCsv,
  listBulkImportBatches,
  previewBulkImportCsv,
} from "@/modules/imports/service";
import { getResidentLedgerForStaff } from "@/modules/ledger/service";
import {
  getPrivateResidentDocumentForPortal,
  uploadPrivateResidentDocumentForPortal,
} from "@/modules/portal/service";
import {
  getPrivateResidentDocumentForStaff,
  uploadPrivateResidentDocumentForStaff,
} from "@/modules/residents/service";

const createdDocumentIds: string[] = [];
const createdPropertyIds: string[] = [];

async function getStaffCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveStaffContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

async function getResidentCtx(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return resolveResidentContextForUser({
    id: user.id,
    email: user.email!,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });
}

afterAll(async () => {
  if (createdDocumentIds.length > 0) {
    await db.residentDocument.deleteMany({
      where: { id: { in: createdDocumentIds } },
    });
  }
  for (const propId of createdPropertyIds) {
    const residents = await db.resident.findMany({
      where: { propertyId: propId },
      select: { id: true },
    });
    const resIds = residents.map((r) => r.id);
    if (resIds.length > 0) {
      await db.ledgerEntry.deleteMany({
        where: { residentId: { in: resIds } },
      });
      await db.securityDeposit.deleteMany({
        where: { residentId: { in: resIds } },
      });
      await db.checkIn.deleteMany({
        where: { allocation: { residentId: { in: resIds } } },
      });
      await db.bedAllocation.deleteMany({
        where: { residentId: { in: resIds } },
      });
      await db.emergencyContact.deleteMany({
        where: { residentId: { in: resIds } },
      });
      await db.residentDocument.deleteMany({
        where: { residentId: { in: resIds } },
      });
      await db.resident.deleteMany({ where: { id: { in: resIds } } });
    }
    await db.bulkImportBatch.deleteMany({ where: { propertyId: propId } });
    await db.bed.deleteMany({ where: { propertyId: propId } });
    await db.room.deleteMany({ where: { propertyId: propId } });
    await db.roomType.deleteMany({ where: { propertyId: propId } });
    const blds = await db.building.findMany({
      where: { propertyId: propId },
      select: { id: true },
    });
    for (const b of blds) {
      await db.floor.deleteMany({ where: { buildingId: b.id } });
    }
    await db.building.deleteMany({ where: { propertyId: propId } });
    await db.property.deleteMany({ where: { id: propId } });
  }
  await db.$disconnect();
});

describe("FR-04 Private documents & FR-05 Bulk CSV import integration tests", () => {
  test("Private documents enforce staff property scope, role permissions, and resident isolation", async () => {
    const ownerCtx = await getStaffCtx("owner@aaravresidency.in");
    const adminCtx = await getStaffCtx("admin@aaravresidency.in");
    const maintCtx = await getStaffCtx("maintenance@aaravresidency.in");
    const portalCtx = await getResidentCtx("resident1@aaravresidency.in");

    const korResident = await db.resident.findFirstOrThrow({
      where: { propertyId: "prop_koramangala" },
      select: { id: true },
    });
    const indResident = await db.resident.findFirstOrThrow({
      where: { propertyId: "prop_indiranagar" },
      select: { id: true },
    });

    const samplePdf = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x45, 0x4f,
      0x46, 0x0a,
    ]);

    // Staff owner uploads private doc to Koramangala resident
    const staffDoc = await uploadPrivateResidentDocumentForStaff(ownerCtx, {
      residentId: korResident.id,
      documentType: "PASSPORT",
      lastFour: "9012",
      fileName: "passport.pdf",
      claimedMimeType: "application/pdf",
      bytes: samplePdf,
    });
    createdDocumentIds.push(staffDoc.id);
    expect(staffDoc.fileName).toBe("passport.pdf");

    // Koramangala Admin can read Koramangala doc, CANNOT read or upload Indiranagar doc
    const downloadedByAdmin = await getPrivateResidentDocumentForStaff(
      adminCtx,
      staffDoc.id,
    );
    expect(downloadedByAdmin.bytes.byteLength).toBe(samplePdf.byteLength);

    await expect(
      uploadPrivateResidentDocumentForStaff(adminCtx, {
        residentId: indResident.id,
        documentType: "PASSPORT",
        lastFour: "1111",
        fileName: "x.pdf",
        claimedMimeType: "application/pdf",
        bytes: samplePdf,
      }),
    ).rejects.toThrow(ForbiddenError);

    // Maintenance role cannot upload or read private ID docs
    await expect(
      getPrivateResidentDocumentForStaff(maintCtx, staffDoc.id),
    ).rejects.toThrow(ForbiddenError);

    // Resident uploads own private PNG in portal and retrieves it
    const samplePng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const ownDoc = await uploadPrivateResidentDocumentForPortal(portalCtx, {
      documentType: "GOV_ID",
      lastFour: "7788",
      fileName: "govid.png",
      claimedMimeType: "image/png",
      bytes: samplePng,
    });
    createdDocumentIds.push(ownDoc.id);

    const ownDownloaded = await getPrivateResidentDocumentForPortal(
      portalCtx,
      ownDoc.id,
    );
    expect(ownDownloaded.mimeType).toBe("image/png");

    // Cross-resident download denied
    if (korResident.id !== portalCtx.resident.id) {
      await expect(
        getPrivateResidentDocumentForPortal(portalCtx, staffDoc.id),
      ).rejects.toThrow(NotFoundError);
    }
  }, 60000);

  test("Bulk CSV import validates rows, detects duplicates, processes partial batches recoverably, and is idempotent on re-import", async () => {
    const ownerBaseCtx = await getStaffCtx("owner@aaravresidency.in");
    const maintCtx = await getStaffCtx("maintenance@aaravresidency.in");

    expect(() => getBulkImportTemplateCsv(maintCtx)).toThrow(ForbiddenError);
    const templateCsv = getBulkImportTemplateCsv(ownerBaseCtx);
    expect(templateCsv).toContain("openingBalanceEffectiveDate");
    expect(templateCsv).toContain("openingBalancePeriod");

    const suffix = Date.now().toString().slice(-6);
    const prop = await db.property.create({
      data: {
        organizationId: ownerBaseCtx.organization.id,
        name: `CSV Import Property ${suffix}`,
        addressLine: "10 Import Ave",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
        billingDay: 1,
        noticePeriodDays: 30,
        defaultDeposit: "12000.00",
      },
    });
    createdPropertyIds.push(prop.id);

    const bld = await db.building.create({
      data: { propertyId: prop.id, name: "Block C" },
    });
    const flr = await db.floor.create({
      data: { buildingId: bld.id, name: "First", level: 1 },
    });
    const rt = await db.roomType.create({
      data: { propertyId: prop.id, name: "Double", sharingCount: 2 },
    });
    const room = await db.room.create({
      data: {
        propertyId: prop.id,
        floorId: flr.id,
        roomTypeId: rt.id,
        number: "C-101",
      },
    });
    const bed1 = await db.bed.create({
      data: {
        propertyId: prop.id,
        roomId: room.id,
        code: `C101-A-${suffix}`,
        monthlyRent: "11000.00",
        status: BedStatus.VACANT,
      },
    });
    const bed2 = await db.bed.create({
      data: {
        propertyId: prop.id,
        roomId: room.id,
        code: `C101-B-${suffix}`,
        monthlyRent: "11000.00",
        status: BedStatus.VACANT,
      },
    });

    const ownerCtx = await getStaffCtx("owner@aaravresidency.in");

    const email1 = `csv.one.${suffix}@test.local`;
    const email2 = `csv.two.${suffix}@test.local`;
    const csvPayload = [
      "firstName,lastName,email,phone,emergencyName,emergencyPhone,emergencyRelationship,agreementStatus,bedCode,startDate,allocationMode,rulesAcknowledged,monthlyRent,depositAmount,openingBalanceDue,openingBalanceEffectiveDate,openingBalancePeriod",
      `One,Resident,${email1},+919900001111,Guard One,+919900001112,Parent,SIGNED,${bed1.code},2026-12-01,CHECK_IN,true,11000.00,12000.00,2500.00,2026-12-01,2026-12`,
      // Duplicate email row in same file
      `OneDup,Resident,${email1},+919900001111,Guard One,+919900001112,Parent,SIGNED,${bed2.code},2026-12-01,CHECK_IN,true,11000.00,0,0,,`,
      // Invalid row: openingBalanceDue > 0 without openingBalanceEffectiveDate or period
      `Bad,Row,bad.${suffix}@test.local,+919900002222,Guard Bad,+919900002223,Parent,PENDING,,,,true,,0,900.00,,`,
      // Valid prospect row with opening balance & period
      `Two,Resident,${email2},+919900003333,Guard Two,+919900003334,Sibling,PENDING,,,,true,,5000.00,1500.00,,2026-11`,
    ].join("\n");

    const preview = await previewBulkImportCsv(ownerCtx, {
      propertyId: prop.id,
      fileName: "residents.csv",
      csvText: csvPayload,
    });
    expect(preview.totalRows).toBe(4);
    expect(preview.readyCount).toBe(2);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.failedCount).toBe(1);

    // Concurrent execution: recoverable partial import + idempotency
    const [exec1, exec2] = await Promise.all([
      executeBulkImportCsv(ownerCtx, {
        propertyId: prop.id,
        fileName: "residents.csv",
        csvText: csvPayload,
      }),
      executeBulkImportCsv(ownerCtx, {
        propertyId: prop.id,
        fileName: "residents.csv",
        csvText: csvPayload,
      }),
    ]);

    expect(exec1.createdCount + exec2.createdCount).toBe(2);
    expect(
      exec1.status === BulkImportStatus.PARTIAL ||
        exec2.status === BulkImportStatus.PARTIAL,
    ).toBe(true);

    const createdResidents = await db.resident.findMany({
      where: { propertyId: prop.id },
      orderBy: { email: "asc" },
    });
    expect(createdResidents).toHaveLength(2);

    const resOne = createdResidents.find((r) => r.email === email1)!;
    const ledgerOne = await getResidentLedgerForStaff(ownerCtx, resOne.id);
    expect(ledgerOne.summary.rentBalanceDue).toBe("2500.00");
    expect(ledgerOne.summary.depositHeld).toBe("12000.00");

    // Re-importing same CSV safely skips both existing residents
    const replay = await executeBulkImportCsv(ownerCtx, {
      propertyId: prop.id,
      fileName: "residents-replay.csv",
      csvText: csvPayload,
    });
    expect(replay.createdCount).toBe(0);
    expect(replay.skippedCount).toBe(3);
    expect(replay.failedCount).toBe(1);

    const history = await listBulkImportBatches(ownerCtx);
    expect(history.batches.some((b) => b.id === exec1.batchId)).toBe(true);

    const reportCsv = await getBulkImportBatchReportCsv(
      ownerCtx,
      replay.batchId,
    );
    expect(reportCsv.csv).toContain("SKIPPED_EXISTING");
    expect(reportCsv.csv).toContain("DUPLICATE_IN_FILE");
  }, 120000);
});
