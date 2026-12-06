"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";

interface ToastBannerProps {
  status?: "success" | "error";
  message?: string;
}

export function ToastBanner({ status, message }: ToastBannerProps) {
  if (!message) return null;

  if (status === "success") {
    return (
      <div
        role="status"
        className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-200"
      >
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        <span>{message}</span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
