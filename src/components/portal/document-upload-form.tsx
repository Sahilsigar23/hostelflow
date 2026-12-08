"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";

export function PortalDocumentUploadForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [documentType, setDocumentType] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [file, setFile] = useState<File | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setFeedback({
        status: "error",
        message: "Please select a document file.",
      });
      return;
    }

    const fd = new FormData();
    fd.set("documentType", documentType);
    fd.set("lastFour", lastFour);
    fd.set("file", file);

    setFeedback({});
    startTransition(async () => {
      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: fd,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          status: "error",
          message: payload.error ?? "Upload failed.",
        });
        return;
      }

      setFeedback({
        status: "success",
        message:
          "Document uploaded privately and queued for staff verification.",
      });
      setDocumentType("");
      setLastFour("");
      setFile(null);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <ToastBanner status={feedback.status} message={feedback.message} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="portal-doc-type">Document type</Label>
          <Input
            id="portal-doc-type"
            onChange={(e) => setDocumentType(e.target.value)}
            placeholder="PASSPORT / GOV_ID"
            required
            value={documentType}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="portal-doc-last4">Last 4 characters</Label>
          <Input
            id="portal-doc-last4"
            maxLength={4}
            onChange={(e) => setLastFour(e.target.value)}
            placeholder="4821"
            required
            value={lastFour}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="portal-doc-file">
            File (PDF/JPG/PNG/WEBP, max 4 MB)
          </Label>
          <Input
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            id="portal-doc-file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            required
            type="file"
          />
        </div>
      </div>
      <Button disabled={isPending} size="sm" type="submit">
        <Upload className="mr-2 h-4 w-4" />
        {isPending ? "Uploading..." : "Upload Private Document"}
      </Button>
    </form>
  );
}
