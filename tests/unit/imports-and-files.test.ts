import { describe, expect, test } from "vitest";
import { CsvParseError, parseCsvText } from "@/lib/csv";
import {
  MAX_CSV_IMPORT_BYTES,
  MAX_DOCUMENT_BYTES,
  validateCsvByteSize,
} from "@/lib/files/limits";
import {
  FileValidationError,
  validateResidentDocumentBuffer,
} from "@/lib/files/validation";
import { bulkImportRowSchema } from "@/lib/validations/imports";

describe("CSV parser, bulk import row validation, and private file validator", () => {
  test("parseCsvText handles UTF-8 BOM, CRLF, quoted commas/newlines, and escaped quotes", () => {
    const csv =
      '\uFEFFfirstName,lastName,note\r\n"Ananya","Rao","Room 101, ""East Wing""\nPrefers top bunk"\r\nRohan,Verma,Standard\r\n';
    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(["firstName", "lastName", "note"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].record.firstName).toBe("Ananya");
    expect(parsed.rows[0].record.note).toBe(
      'Room 101, "East Wing"\nPrefers top bunk',
    );
    expect(() => parseCsvText('"unterminated')).toThrow(CsvParseError);
  });

  test("bulkImportRowSchema enforces bed startDate and opening-balance date/period", () => {
    const missingStart = bulkImportRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "a@b.com",
      phone: "+919999999999",
      emergencyName: "Parent",
      emergencyPhone: "+918888888888",
      emergencyRelationship: "Parent",
      bedCode: "B-101",
    });
    expect(missingStart.success).toBe(false);

    const missingOpeningDate = bulkImportRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "a@b.com",
      phone: "+919999999999",
      emergencyName: "Parent",
      emergencyPhone: "+918888888888",
      emergencyRelationship: "Parent",
      openingBalanceDue: "1500.00",
    });
    expect(missingOpeningDate.success).toBe(false);

    const validWithPeriod = bulkImportRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "A@B.COM",
      phone: "+919999999999",
      emergencyName: "Parent",
      emergencyPhone: "+918888888888",
      emergencyRelationship: "Parent",
      openingBalanceDue: "1500.00",
      openingBalancePeriod: "2026-12",
    });
    expect(validWithPeriod.success).toBe(true);
    if (validWithPeriod.success) {
      expect(validWithPeriod.data.email).toBe("a@b.com");
    }
  });

  test("validateResidentDocumentBuffer checks magic bytes, size cap, MIME mismatch, and filename safety", () => {
    const validPdf = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x00, 0x00, 0x00,
    ]);
    const pdfMeta = validateResidentDocumentBuffer({
      bytes: validPdf,
      originalName: "../../secret/passport scan?.pdf",
      claimedMimeType: "application/pdf",
    });
    expect(pdfMeta.mimeType).toBe("application/pdf");
    expect(pdfMeta.fileName).toBe("passport-scan.pdf");
    expect(pdfMeta.sha256).toHaveLength(64);

    // Spoofed HTML payload masquerading as JPEG
    const spoofedHtml = new TextEncoder().encode("<svg onload=alert(1)></svg>");
    expect(() =>
      validateResidentDocumentBuffer({
        bytes: spoofedHtml,
        originalName: "id.jpg",
        claimedMimeType: "image/jpeg",
      }),
    ).toThrow(FileValidationError);

    expect(MAX_DOCUMENT_BYTES).toBe(4 * 1024 * 1024);

    // Exact 4 MB PDF passes validation
    const maxAllowed = new Uint8Array(MAX_DOCUMENT_BYTES);
    maxAllowed[0] = 0x25;
    maxAllowed[1] = 0x50;
    maxAllowed[2] = 0x44;
    maxAllowed[3] = 0x46;
    maxAllowed[4] = 0x2d;
    const maxMeta = validateResidentDocumentBuffer({
      bytes: maxAllowed,
      originalName: "exact-4mb.pdf",
      claimedMimeType: "application/pdf",
    });
    expect(maxMeta.byteSize).toBe(4 * 1024 * 1024);

    // Oversized buffer > 4 MB fails
    const oversized = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
    oversized[0] = 0x25;
    oversized[1] = 0x50;
    oversized[2] = 0x44;
    oversized[3] = 0x46;
    oversized[4] = 0x2d;
    expect(() =>
      validateResidentDocumentBuffer({
        bytes: oversized,
        originalName: "big.pdf",
        claimedMimeType: "application/pdf",
      }),
    ).toThrow(/4 MB/i);
  });

  test("validateCsvByteSize enforces the 4 MB serverless limit", () => {
    expect(MAX_CSV_IMPORT_BYTES).toBe(4 * 1024 * 1024);
    expect(() => validateCsvByteSize(MAX_CSV_IMPORT_BYTES)).not.toThrow();
    expect(() => validateCsvByteSize(0)).toThrow(/empty/i);
    expect(() => validateCsvByteSize(MAX_CSV_IMPORT_BYTES + 1)).toThrow(
      /4 MB/i,
    );
  });
});
