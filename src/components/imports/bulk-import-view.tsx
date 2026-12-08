"use client";

import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  History,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  executeBulkImportAction,
  previewBulkImportAction,
} from "@/app/actions/imports";
import type { ActionFeedback } from "@/app/actions/organizations";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { MAX_CSV_IMPORT_BYTES } from "@/lib/files/limits";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";
import type {
  BulkImportPreviewResult,
  ImportRowReportItem,
} from "@/modules/imports/service";

interface ImportBatchSummary {
  id: string;
  propertyId: string;
  propertyName: string;
  uploadedBy: string;
  fileName: string;
  fileHash: string;
  status: string;
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: string;
}

interface BulkImportViewProps {
  canWrite: boolean;
  properties: Array<{ id: string; name: string }>;
  batches: ImportBatchSummary[];
}

const ROW_STATUS_BADGE: Record<
  ImportRowReportItem["status"],
  "default" | "secondary" | "warning" | "outline" | "destructive" | "success"
> = {
  READY: "secondary",
  CREATED: "success",
  SKIPPED_EXISTING: "outline",
  DUPLICATE_IN_FILE: "warning",
  FAILED: "destructive",
};

export function BulkImportView({
  canWrite,
  properties,
  batches,
}: BulkImportViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    properties[0]?.id ?? "",
  );
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BulkImportPreviewResult | null>(null);
  const [lastBatch, setLastBatch] = useState<{
    batchId: string;
    status: string;
    fileName: string;
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    rows: ImportRowReportItem[];
  } | null>(null);

  function buildFormData(): FormData | null {
    if (!selectedPropertyId) {
      setFeedback({ status: "error", message: "Select a property first." });
      return null;
    }
    if (!csvFile) {
      setFeedback({ status: "error", message: "Choose a CSV file to upload." });
      return null;
    }
    if (csvFile.size > MAX_CSV_IMPORT_BYTES) {
      setFeedback({
        status: "error",
        message: "CSV file exceeds the maximum allowed size of 4 MB.",
      });
      return null;
    }
    const fd = new FormData();
    fd.set("propertyId", selectedPropertyId);
    fd.set("file", csvFile);
    return fd;
  }

  function handlePreview() {
    const fd = buildFormData();
    if (!fd) return;
    setFeedback({});
    setLastBatch(null);
    startTransition(async () => {
      const res = await previewBulkImportAction(fd);
      setFeedback({ status: res.status, message: res.message });
      if (res.status === "success" && res.preview) {
        setPreview(res.preview);
      }
    });
  }

  function handleExecute() {
    const fd = buildFormData();
    if (!fd) return;
    setFeedback({});
    startTransition(async () => {
      const res = await executeBulkImportAction(fd);
      setFeedback({ status: res.status, message: res.message });
      if (res.status === "success" && res.batch) {
        setLastBatch(res.batch);
        setPreview(null);
        router.refresh();
      }
    });
  }

  const activeRows = lastBatch?.rows ?? preview?.rows ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Bulk CSV Import
          </h1>
          <p className="text-sm text-muted-foreground">
            Migrate existing hostel residents, bed assignments, deposits, and
            dated opening balances idempotently.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/residents"
          >
            Back to Residents
          </Link>
          {canWrite ? (
            <a
              className={buttonVariants({ size: "sm", variant: "outline" })}
              download
              href="/api/imports/template"
            >
              <Download className="mr-1.5 h-4 w-4" />
              Download CSV Template
            </a>
          ) : null}
        </div>
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      {canWrite && properties.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              <span>Upload &amp; Validate CSV</span>
            </CardTitle>
            <CardDescription>
              Preview row validation and duplicates first, then run atomic
              per-row transactional import. Re-importing skips existing emails
              safely.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="import-property">Target Property</Label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  id="import-property"
                  onChange={(e) => {
                    setSelectedPropertyId(e.target.value);
                    setPreview(null);
                  }}
                  value={selectedPropertyId}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-csv-file">
                  CSV File (.csv, max 4 MB)
                </Label>
                <Input
                  accept=".csv,text/csv"
                  id="import-csv-file"
                  onChange={(e) => {
                    setCsvFile(e.target.files?.[0] ?? null);
                    setPreview(null);
                    setLastBatch(null);
                  }}
                  type="file"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                disabled={isPending || !csvFile}
                onClick={handlePreview}
                type="button"
                variant="outline"
              >
                <FileUp className="mr-1.5 h-4 w-4" />
                {isPending ? "Checking..." : "Preview & Validate"}
              </Button>
              <Button
                disabled={isPending || !csvFile}
                onClick={handleExecute}
                type="button"
              >
                <Play className="mr-1.5 h-4 w-4" />
                {isPending ? "Importing..." : "Run Safe Import"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeRows ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  <span>
                    {lastBatch
                      ? `Import Result (${lastBatch.status})`
                      : "Dry-Run Validation Preview"}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lastBatch
                    ? `${lastBatch.createdCount} created · ${lastBatch.skippedCount} skipped/duplicate · ${lastBatch.failedCount} failed`
                    : `${preview?.readyCount ?? 0} ready · ${(preview?.skippedExistingCount ?? 0) + (preview?.duplicateCount ?? 0)} skipped/duplicate · ${preview?.failedCount ?? 0} invalid`}
                </CardDescription>
              </div>
              {lastBatch ? (
                <a
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  download
                  href={`/api/imports/${lastBatch.batchId}/errors`}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download Row Report CSV
                </a>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Row</th>
                    <th className="py-2 pr-3">Resident</th>
                    <th className="py-2 pr-3">Bed</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Key</th>
                    <th className="py-2">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {activeRows.map((r) => (
                    <tr key={`${r.rowNumber}-${r.idempotencyKey}`}>
                      <td className="py-2 pr-3 tabular-nums text-xs">
                        #{r.rowNumber}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="font-medium">{r.fullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.email}
                        </div>
                      </td>
                      <td className="py-2 pr-3 font-mono text-xs">
                        {r.bedCode || "—"}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant={ROW_STATUS_BADGE[r.status]}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-muted-foreground">
                        {r.idempotencyKey.slice(0, 12)}
                      </td>
                      <td className="py-2 text-xs text-muted-foreground">
                        {r.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            <span>Import Batch History</span>
          </CardTitle>
          <CardDescription>
            Auditable log of CSV migration runs with downloadable row-level
            error &amp; idempotency reports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No bulk imports executed yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">File</th>
                    <th className="py-2 pr-3">Property</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Created</th>
                    <th className="py-2 pr-3 text-right">Skipped</th>
                    <th className="py-2 pr-3 text-right">Failed</th>
                    <th className="py-2 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground">
                        {b.createdAt.slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{b.fileName}</div>
                        <div className="text-xs text-muted-foreground">
                          by {b.uploadedBy}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {b.propertyName}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            b.status === "COMPLETED"
                              ? "success"
                              : b.status === "FAILED"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {b.createdCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {b.skippedCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {b.failedCount}
                      </td>
                      <td className="py-2.5 text-right">
                        <a
                          className={buttonVariants({
                            size: "xs",
                            variant: "outline",
                          })}
                          download
                          href={`/api/imports/${b.id}/errors`}
                        >
                          <Download className="mr-1 h-3 w-3" />
                          Report CSV
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
