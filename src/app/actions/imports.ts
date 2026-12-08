"use server";

import { revalidatePath } from "next/cache";
import { validateCsvByteSize } from "@/lib/files/limits";
import { requireStaffContext } from "@/lib/permissions";
import {
  executeBulkImportCsv,
  previewBulkImportCsv,
  type BulkImportPreviewResult,
  type ImportRowReportItem,
} from "@/modules/imports/service";

export interface PreviewImportActionResult {
  status: "success" | "error";
  message?: string;
  preview?: BulkImportPreviewResult;
}

export interface ExecuteImportActionResult {
  status: "success" | "error";
  message?: string;
  batch?: {
    batchId: string;
    status: string;
    propertyName: string;
    fileName: string;
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    rows: ImportRowReportItem[];
  };
}

async function readCsvUploadFromForm(formData: FormData): Promise<{
  propertyId: string;
  fileName: string;
  csvText: string;
}> {
  const propertyId = String(formData.get("propertyId") ?? "").trim();
  if (!propertyId) {
    throw new Error("Please select a target property.");
  }

  const rawTextField = formData.get("csvText");
  const fileEntry = formData.get("file");

  if (fileEntry instanceof File && fileEntry.size > 0) {
    validateCsvByteSize(fileEntry.size);
    return {
      propertyId,
      fileName: fileEntry.name || "import.csv",
      csvText: await fileEntry.text(),
    };
  }

  if (typeof rawTextField === "string" && rawTextField.trim().length > 0) {
    validateCsvByteSize(Buffer.byteLength(rawTextField, "utf8"));
    return {
      propertyId,
      fileName: String(formData.get("fileName") ?? "import.csv"),
      csvText: rawTextField,
    };
  }

  throw new Error("Please upload a CSV file.");
}

export async function previewBulkImportAction(
  formData: FormData,
): Promise<PreviewImportActionResult> {
  try {
    const upload = await readCsvUploadFromForm(formData);
    const ctx = await requireStaffContext({
      capability: "residents:write",
      propertyId: upload.propertyId,
    });
    const preview = await previewBulkImportCsv(ctx, upload);
    return {
      status: "success",
      message: `Parsed ${preview.totalRows} row(s): ${preview.readyCount} ready, ${preview.skippedExistingCount + preview.duplicateCount} skipped/duplicates, ${preview.failedCount} error(s).`,
      preview,
    };
  } catch (err) {
    return {
      status: "error",
      message:
        err instanceof Error ? err.message : "Could not preview CSV file.",
    };
  }
}

export async function executeBulkImportAction(
  formData: FormData,
): Promise<ExecuteImportActionResult> {
  try {
    const upload = await readCsvUploadFromForm(formData);
    const ctx = await requireStaffContext({
      capability: "residents:write",
      propertyId: upload.propertyId,
    });
    const result = await executeBulkImportCsv(ctx, upload);

    revalidatePath("/imports");
    revalidatePath("/residents");
    revalidatePath("/rooms");
    revalidatePath("/payments");
    revalidatePath("/overview");

    return {
      status: "success",
      message: `Import ${result.status}: ${result.createdCount} created, ${result.skippedCount} skipped, ${result.failedCount} failed.`,
      batch: result,
    };
  } catch (err) {
    return {
      status: "error",
      message:
        err instanceof Error ? err.message : "Could not process CSV import.",
    };
  }
}
