import { createHash } from "node:crypto";
import {
  AllocationStatus,
  BedStatus,
  BulkImportStatus,
  LedgerEntryType,
  Prisma,
  ResidentStatus,
} from "@prisma/client";
import Decimal from "decimal.js";
import { CsvParseError, parseCsvText } from "@/lib/csv";
import { db } from "@/lib/db";
import { validateCsvByteSize } from "@/lib/files/limits";
import { formatMoneyString, toDecimal } from "@/lib/money";
import {
  ForbiddenError,
  NotFoundError,
  hasStaffCapability,
  writeAuditLog,
  type StaffContext,
} from "@/lib/permissions/guards";
import {
  BULK_IMPORT_TEMPLATE_HEADERS,
  bulkImportRowSchema,
  type BulkImportRowInput,
} from "@/lib/validations/imports";
import { ConflictError } from "@/modules/auth/service";
import { buildCsvDocument } from "@/modules/reports/service";

export type ImportRowOutcomeStatus =
  "READY" | "CREATED" | "SKIPPED_EXISTING" | "DUPLICATE_IN_FILE" | "FAILED";

export interface ImportRowReportItem {
  rowNumber: number;
  email: string;
  fullName: string;
  bedCode: string;
  idempotencyKey: string;
  status: ImportRowOutcomeStatus;
  message: string;
  residentId?: string;
}

export interface BulkImportPreviewResult {
  propertyId: string;
  propertyName: string;
  fileName: string;
  fileHash: string;
  totalRows: number;
  readyCount: number;
  skippedExistingCount: number;
  duplicateCount: number;
  failedCount: number;
  rows: ImportRowReportItem[];
}

export function buildBulkImportRowKey(
  organizationId: string,
  propertyId: string,
  email: string,
): string {
  const normalized = `${organizationId}:${propertyId}:${email.trim().toLowerCase()}`;
  return createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}

export function getBulkImportTemplateCsv(ctx: StaffContext): string {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }
  return buildCsvDocument(
    [...BULK_IMPORT_TEMPLATE_HEADERS],
    [
      [
        "Ananya",
        "Rao",
        "ananya.rao@example.in",
        "+919820011223",
        "Suresh Rao",
        "+919820011224",
        "Father",
        "SIGNED",
        "K-101-A",
        "2026-12-01",
        "CHECK_IN",
        "true",
        "12000.00",
        "15000.00",
        "2500.00",
        "2026-12-01",
        "2026-12",
      ],
    ],
  );
}

function normalizeRequiredHeaders(headers: string[]) {
  const required = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "emergencyName",
    "emergencyPhone",
    "emergencyRelationship",
  ];
  const headerSet = new Set(headers);
  const missing = required.filter((col) => !headerSet.has(col));
  if (missing.length > 0) {
    throw new CsvParseError(
      `Missing required CSV column(s): ${missing.join(", ")}`,
    );
  }
}

async function analyzeBulkImportCsv(
  ctx: StaffContext,
  input: { propertyId: string; fileName: string; csvText: string },
) {
  if (!hasStaffCapability(ctx.role, "residents:write")) {
    throw new ForbiddenError("Resident write permission required");
  }
  if (!ctx.allowedPropertyIds.includes(input.propertyId)) {
    throw new ForbiddenError("Property is outside your authorized scope");
  }

  const property = await db.property.findFirst({
    where: {
      id: input.propertyId,
      organizationId: ctx.organization.id,
      archivedAt: null,
    },
    select: { id: true, name: true },
  });
  if (!property) {
    throw new NotFoundError("Active property not found");
  }

  validateCsvByteSize(Buffer.byteLength(input.csvText, "utf8"));

  const parsedTable = parseCsvText(input.csvText);
  normalizeRequiredHeaders(parsedTable.headers);
  const fileHash = createHash("sha256").update(input.csvText).digest("hex");

  const [existingResidents, beds, activeOrgAllocsCount] = await Promise.all([
    db.resident.findMany({
      where: { organizationId: ctx.organization.id },
      select: { id: true, email: true },
    }),
    db.bed.findMany({
      where: {
        propertyId: property.id,
        archivedAt: null,
      },
      include: {
        allocations: {
          where: {
            status: {
              in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
            },
          },
          select: { id: true },
        },
      },
    }),
    db.bedAllocation.count({
      where: {
        resident: { organizationId: ctx.organization.id },
        status: { in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED] },
      },
    }),
  ]);

  const existingEmailSet = new Set(
    existingResidents.map((r) => r.email.toLowerCase()),
  );
  const bedMap = new Map(beds.map((b) => [b.code.toLowerCase(), b]));

  const seenEmailsInFile = new Set<string>();
  const seenBedsInFile = new Set<string>();
  let projectedNewAllocs = 0;

  const analyzed: Array<{
    rowNumber: number;
    report: ImportRowReportItem;
    validated?: BulkImportRowInput;
    bed?: (typeof beds)[number];
  }> = [];

  for (const rawRow of parsedTable.rows) {
    const rawEmail = (rawRow.record.email ?? "").trim().toLowerCase();
    const rawName =
      `${rawRow.record.firstName ?? ""} ${rawRow.record.lastName ?? ""}`.trim();
    const rawBedCode = (rawRow.record.bedCode ?? "").trim();
    const idempotencyKey = rawEmail
      ? buildBulkImportRowKey(ctx.organization.id, property.id, rawEmail)
      : `invalid-row-${rawRow.rowNumber}`;

    const zodResult = bulkImportRowSchema.safeParse(rawRow.record);
    if (!zodResult.success) {
      const firstIssue = zodResult.error.issues[0];
      const fieldLabel = firstIssue?.path.length
        ? `${firstIssue.path.join(".")}: `
        : "";
      analyzed.push({
        rowNumber: rawRow.rowNumber,
        report: {
          rowNumber: rawRow.rowNumber,
          email: rawEmail,
          fullName: rawName || "(unknown)",
          bedCode: rawBedCode,
          idempotencyKey,
          status: "FAILED",
          message: `${fieldLabel}${firstIssue?.message ?? "Invalid row"}`,
        },
      });
      continue;
    }

    const row = zodResult.data;
    const fullName = `${row.firstName} ${row.lastName}`.trim();

    if (seenEmailsInFile.has(row.email)) {
      analyzed.push({
        rowNumber: rawRow.rowNumber,
        report: {
          rowNumber: rawRow.rowNumber,
          email: row.email,
          fullName,
          bedCode: row.bedCode ?? "",
          idempotencyKey,
          status: "DUPLICATE_IN_FILE",
          message: `Duplicate email "${row.email}" appears earlier in the CSV file.`,
        },
      });
      continue;
    }
    seenEmailsInFile.add(row.email);

    if (existingEmailSet.has(row.email)) {
      analyzed.push({
        rowNumber: rawRow.rowNumber,
        report: {
          rowNumber: rawRow.rowNumber,
          email: row.email,
          fullName,
          bedCode: row.bedCode ?? "",
          idempotencyKey,
          status: "SKIPPED_EXISTING",
          message:
            "Resident email already exists in organization; will skip safely.",
        },
      });
      continue;
    }

    let matchedBed: (typeof beds)[number] | undefined;
    if (row.bedCode) {
      const bedKey = row.bedCode.toLowerCase();
      if (seenBedsInFile.has(bedKey)) {
        analyzed.push({
          rowNumber: rawRow.rowNumber,
          report: {
            rowNumber: rawRow.rowNumber,
            email: row.email,
            fullName,
            bedCode: row.bedCode,
            idempotencyKey,
            status: "DUPLICATE_IN_FILE",
            message: `Duplicate bedCode "${row.bedCode}" assigned to an earlier row in this CSV.`,
          },
        });
        continue;
      }

      matchedBed = bedMap.get(bedKey);
      if (!matchedBed) {
        analyzed.push({
          rowNumber: rawRow.rowNumber,
          report: {
            rowNumber: rawRow.rowNumber,
            email: row.email,
            fullName,
            bedCode: row.bedCode,
            idempotencyKey,
            status: "FAILED",
            message: `Bed "${row.bedCode}" does not exist in ${property.name}.`,
          },
        });
        continue;
      }
      if (matchedBed.status === BedStatus.MAINTENANCE) {
        analyzed.push({
          rowNumber: rawRow.rowNumber,
          report: {
            rowNumber: rawRow.rowNumber,
            email: row.email,
            fullName,
            bedCode: row.bedCode,
            idempotencyKey,
            status: "FAILED",
            message: `Bed "${row.bedCode}" is blocked for maintenance.`,
          },
        });
        continue;
      }
      if (matchedBed.allocations.length > 0) {
        analyzed.push({
          rowNumber: rawRow.rowNumber,
          report: {
            rowNumber: rawRow.rowNumber,
            email: row.email,
            fullName,
            bedCode: row.bedCode,
            idempotencyKey,
            status: "FAILED",
            message: `Bed "${row.bedCode}" is already occupied or reserved.`,
          },
        });
        continue;
      }

      if (
        activeOrgAllocsCount + projectedNewAllocs >=
        ctx.organization.bedQuota
      ) {
        analyzed.push({
          rowNumber: rawRow.rowNumber,
          report: {
            rowNumber: rawRow.rowNumber,
            email: row.email,
            fullName,
            bedCode: row.bedCode,
            idempotencyKey,
            status: "FAILED",
            message: `Organization plan bed quota (${ctx.organization.bedQuota}) exceeded.`,
          },
        });
        continue;
      }

      seenBedsInFile.add(bedKey);
      projectedNewAllocs += 1;
    }

    analyzed.push({
      rowNumber: rawRow.rowNumber,
      validated: row,
      bed: matchedBed,
      report: {
        rowNumber: rawRow.rowNumber,
        email: row.email,
        fullName,
        bedCode: row.bedCode ?? "",
        idempotencyKey,
        status: "READY",
        message: matchedBed
          ? `Ready to onboard & allocate ${matchedBed.code}.`
          : "Ready to onboard as prospect.",
      },
    });
  }

  return { property, fileHash, analyzed };
}

export async function previewBulkImportCsv(
  ctx: StaffContext,
  input: { propertyId: string; fileName: string; csvText: string },
): Promise<BulkImportPreviewResult> {
  const { property, fileHash, analyzed } = await analyzeBulkImportCsv(
    ctx,
    input,
  );
  const rows = analyzed.map((a) => a.report);
  return {
    propertyId: property.id,
    propertyName: property.name,
    fileName: input.fileName,
    fileHash,
    totalRows: rows.length,
    readyCount: rows.filter((r) => r.status === "READY").length,
    skippedExistingCount: rows.filter((r) => r.status === "SKIPPED_EXISTING")
      .length,
    duplicateCount: rows.filter((r) => r.status === "DUPLICATE_IN_FILE").length,
    failedCount: rows.filter((r) => r.status === "FAILED").length,
    rows,
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

export async function executeBulkImportCsv(
  ctx: StaffContext,
  input: { propertyId: string; fileName: string; csvText: string },
) {
  const { property, fileHash, analyzed } = await analyzeBulkImportCsv(
    ctx,
    input,
  );

  const needsAllocationPerm = analyzed.some(
    (a) => a.validated && Boolean(a.validated.bedCode),
  );
  if (
    needsAllocationPerm &&
    !hasStaffCapability(ctx.role, "allocations:write")
  ) {
    throw new ForbiddenError(
      "Allocation write permission is required to import bed assignments.",
    );
  }

  const needsFinancePerm = analyzed.some(
    (a) =>
      a.validated &&
      (toDecimal(a.validated.depositAmount ?? 0).gt(0) ||
        toDecimal(a.validated.openingBalanceDue ?? 0).gt(0)),
  );
  if (needsFinancePerm && !hasStaffCapability(ctx.role, "billing:write")) {
    throw new ForbiddenError(
      "Billing write permission is required to import opening balances or deposits.",
    );
  }

  const finalRows: ImportRowReportItem[] = [];

  for (const item of analyzed) {
    if (!item.validated) {
      finalRows.push(item.report);
      continue;
    }

    const row = item.validated;
    const keySeed = item.report.idempotencyKey;

    try {
      const outcome = await db.$transaction(async (tx) => {
        const existing = await tx.resident.findFirst({
          where: {
            organizationId: ctx.organization.id,
            email: row.email,
          },
          select: { id: true },
        });

        if (existing) {
          return {
            status: "SKIPPED_EXISTING" as const,
            message: "Resident already exists; skipped idempotently.",
            residentId: existing.id,
          };
        }

        let lockedBed: {
          id: string;
          code: string;
          status: BedStatus;
          monthlyRent: Prisma.Decimal;
        } | null = null;

        if (item.bed) {
          const lockedRows = await tx.$queryRaw<
            Array<{
              id: string;
              code: string;
              status: BedStatus;
              monthlyRent: Prisma.Decimal;
              archivedAt: Date | null;
            }>
          >`
            SELECT id, code, status, "monthlyRent", "archivedAt"
            FROM "Bed"
            WHERE id = ${item.bed.id}
            FOR UPDATE
          `;
          const candidate = lockedRows[0];
          if (!candidate || candidate.archivedAt !== null) {
            throw new NotFoundError(`Bed "${item.bed.code}" no longer active.`);
          }
          if (candidate.status === BedStatus.MAINTENANCE) {
            throw new ConflictError(
              `Bed "${candidate.code}" is marked maintenance.`,
            );
          }
          const openAlloc = await tx.bedAllocation.findFirst({
            where: {
              bedId: candidate.id,
              status: {
                in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
              },
            },
            select: { id: true },
          });
          if (openAlloc) {
            throw new ConflictError(
              `Bed "${candidate.code}" was allocated concurrently.`,
            );
          }

          const activeCount = await tx.bedAllocation.count({
            where: {
              resident: { organizationId: ctx.organization.id },
              status: {
                in: [AllocationStatus.ACTIVE, AllocationStatus.RESERVED],
              },
            },
          });
          if (activeCount >= ctx.organization.bedQuota) {
            throw new ConflictError(
              `Organization bed quota (${ctx.organization.bedQuota}) reached.`,
            );
          }

          lockedBed = candidate;
        }

        const residentStatus =
          lockedBed && row.allocationMode === "CHECK_IN"
            ? ResidentStatus.ACTIVE
            : ResidentStatus.PROSPECT;

        const resident = await tx.resident.create({
          data: {
            organizationId: ctx.organization.id,
            propertyId: property.id,
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            phone: row.phone,
            status: residentStatus,
            agreementStatus: row.agreementStatus,
            emergencyContact: {
              create: {
                name: row.emergencyName,
                phone: row.emergencyPhone,
                relationship: row.emergencyRelationship,
              },
            },
          },
        });

        if (lockedBed && row.startDate) {
          const startDateObj = new Date(`${row.startDate}T00:00:00.000Z`);
          const allocStatus =
            row.allocationMode === "CHECK_IN"
              ? AllocationStatus.ACTIVE
              : AllocationStatus.RESERVED;
          const rentStr = row.monthlyRent ?? lockedBed.monthlyRent.toString();

          const allocation = await tx.bedAllocation.create({
            data: {
              bedId: lockedBed.id,
              residentId: resident.id,
              status: allocStatus,
              startDate: startDateObj,
              monthlyRent: rentStr,
              reason: `CSV Bulk Import (${input.fileName})`,
            },
          });

          if (allocStatus === AllocationStatus.ACTIVE) {
            await tx.checkIn.create({
              data: {
                allocationId: allocation.id,
                checkedInAt: new Date(),
                rulesAcknowledged: row.rulesAcknowledged,
              },
            });
          }

          await tx.bed.update({
            where: { id: lockedBed.id },
            data: {
              status:
                allocStatus === AllocationStatus.ACTIVE
                  ? BedStatus.OCCUPIED
                  : BedStatus.RESERVED,
            },
          });
        }

        const depositDec = new Decimal(row.depositAmount ?? "0");
        if (depositDec.gt(0)) {
          const depStr = formatMoneyString(depositDec);
          const receivedOnStr =
            row.startDate ??
            row.openingBalanceEffectiveDate ??
            new Date().toISOString().slice(0, 10);
          await tx.securityDeposit.create({
            data: {
              residentId: resident.id,
              amount: depStr,
              receivedAt: new Date(`${receivedOnStr}T00:00:00.000Z`),
            },
          });
          await tx.ledgerEntry.create({
            data: {
              organizationId: ctx.organization.id,
              residentId: resident.id,
              type: LedgerEntryType.DEPOSIT_RECEIVED,
              amount: depStr,
              idempotencyKey: `csv-dep:${keySeed}`,
              memo: `Imported security deposit (effective ${receivedOnStr})`,
            },
          });
        }

        const openingDec = new Decimal(row.openingBalanceDue ?? "0");
        if (openingDec.gt(0)) {
          const openStr = formatMoneyString(openingDec);
          const effectiveLabel = [
            row.openingBalanceEffectiveDate
              ? `as of ${row.openingBalanceEffectiveDate}`
              : null,
            row.openingBalancePeriod
              ? `period ${row.openingBalancePeriod}`
              : null,
          ]
            .filter(Boolean)
            .join(", ");

          await tx.ledgerEntry.create({
            data: {
              organizationId: ctx.organization.id,
              residentId: resident.id,
              type: LedgerEntryType.CHARGE,
              amount: openStr,
              idempotencyKey: `csv-openbal:${keySeed}`,
              memo: `Imported opening balance due (${effectiveLabel})`,
            },
          });
        }

        await writeAuditLog(tx, {
          organizationId: ctx.organization.id,
          actorId: ctx.user.id,
          action: "RESIDENT_BULK_IMPORTED",
          entityType: "Resident",
          entityId: resident.id,
          summary: `Imported resident ${resident.firstName} ${resident.lastName} (${resident.email}) via CSV.`,
        });

        return {
          status: "CREATED" as const,
          message: lockedBed
            ? `Onboarded & assigned bed ${lockedBed.code}.`
            : "Onboarded resident profile.",
          residentId: resident.id,
        };
      });

      finalRows.push({
        ...item.report,
        status: outcome.status,
        message: outcome.message,
        residentId: outcome.residentId,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        finalRows.push({
          ...item.report,
          status: "SKIPPED_EXISTING",
          message: "Concurrent duplicate skipped idempotently.",
        });
      } else {
        finalRows.push({
          ...item.report,
          status: "FAILED",
          message: err instanceof Error ? err.message : "Failed to import row.",
        });
      }
    }
  }

  const createdCount = finalRows.filter((r) => r.status === "CREATED").length;
  const skippedCount = finalRows.filter(
    (r) => r.status === "SKIPPED_EXISTING" || r.status === "DUPLICATE_IN_FILE",
  ).length;
  const failedCount = finalRows.filter((r) => r.status === "FAILED").length;

  const status: BulkImportStatus =
    failedCount === 0
      ? BulkImportStatus.COMPLETED
      : createdCount === 0 && skippedCount === 0
        ? BulkImportStatus.FAILED
        : BulkImportStatus.PARTIAL;

  const batch = await db.$transaction(async (tx) => {
    const createdBatch = await tx.bulkImportBatch.create({
      data: {
        organizationId: ctx.organization.id,
        propertyId: property.id,
        uploadedByUserId: ctx.user.id,
        fileName: input.fileName.slice(0, 120),
        fileHash,
        status,
        totalRows: finalRows.length,
        createdCount,
        skippedCount,
        failedCount,
        rowReportJson: finalRows as unknown as Prisma.InputJsonValue,
      },
    });

    await writeAuditLog(tx, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: "BULK_IMPORT_PROCESSED",
      entityType: "BulkImportBatch",
      entityId: createdBatch.id,
      summary: `CSV import "${createdBatch.fileName}" on ${property.name}: ${createdCount} created, ${skippedCount} skipped, ${failedCount} failed.`,
    });

    return createdBatch;
  });

  return {
    batchId: batch.id,
    status: batch.status,
    propertyId: property.id,
    propertyName: property.name,
    fileName: batch.fileName,
    fileHash: batch.fileHash,
    totalRows: batch.totalRows,
    createdCount: batch.createdCount,
    skippedCount: batch.skippedCount,
    failedCount: batch.failedCount,
    rows: finalRows,
  };
}

export async function listBulkImportBatches(ctx: StaffContext) {
  if (!hasStaffCapability(ctx.role, "residents:read")) {
    throw new ForbiddenError("Resident read permission required");
  }

  const [properties, batches] = await Promise.all([
    db.property.findMany({
      where: {
        organizationId: ctx.organization.id,
        id: { in: ctx.allowedPropertyIds },
        archivedAt: null,
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.bulkImportBatch.findMany({
      where: {
        organizationId: ctx.organization.id,
        propertyId: { in: ctx.allowedPropertyIds },
      },
      select: {
        id: true,
        propertyId: true,
        fileName: true,
        fileHash: true,
        status: true,
        totalRows: true,
        createdCount: true,
        skippedCount: true,
        failedCount: true,
        createdAt: true,
        property: { select: { id: true, name: true } },
        uploadedBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return {
    properties,
    batches: batches.map((b) => ({
      id: b.id,
      propertyId: b.propertyId,
      propertyName: b.property.name,
      uploadedBy: b.uploadedBy.name ?? b.uploadedBy.email ?? "Staff",
      fileName: b.fileName,
      fileHash: b.fileHash,
      status: b.status,
      totalRows: b.totalRows,
      createdCount: b.createdCount,
      skippedCount: b.skippedCount,
      failedCount: b.failedCount,
      createdAt: b.createdAt.toISOString(),
    })),
  };
}

export async function getBulkImportBatchReportCsv(
  ctx: StaffContext,
  batchId: string,
) {
  if (!hasStaffCapability(ctx.role, "residents:read")) {
    throw new ForbiddenError("Resident read permission required");
  }

  const batch = await db.bulkImportBatch.findFirst({
    where: {
      id: batchId,
      organizationId: ctx.organization.id,
    },
  });

  if (!batch) {
    throw new NotFoundError("Import batch not found");
  }
  if (!ctx.allowedPropertyIds.includes(batch.propertyId)) {
    throw new ForbiddenError("Import batch is outside your authorized scope");
  }

  const rows = Array.isArray(batch.rowReportJson)
    ? (batch.rowReportJson as unknown as ImportRowReportItem[])
    : [];

  return {
    filename: `import-report-${batch.id}.csv`,
    csv: buildCsvDocument(
      [
        "Row #",
        "Email",
        "Name",
        "Bed Code",
        "Status",
        "Idempotency Key",
        "Message",
      ],
      rows.map((r) => [
        r.rowNumber,
        r.email,
        r.fullName,
        r.bedCode,
        r.status,
        r.idempotencyKey,
        r.message,
      ]),
    ),
  };
}
