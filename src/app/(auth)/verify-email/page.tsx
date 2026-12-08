import { CheckCircle2, MailCheck, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResendVerificationForm } from "@/app/(auth)/verify-email/resend-form";
import { AuthShell } from "@/components/layout/auth-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { verifyEmailToken } from "@/modules/auth/service";

export const metadata: Metadata = {
  title: "Verify Email | HostelFlow",
};

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    pending?: string;
    email?: string;
    preview?: string;
    delivery?: string;
  }>;
}) {
  const params = await searchParams;
  const rawToken = params.token?.trim();

  if (rawToken) {
    let verifiedEmail: string | null = null;
    let errorMessage: string | null = null;

    try {
      const result = await verifyEmailToken(rawToken);
      verifiedEmail = result.email;
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : "Could not verify email.";
    }

    if (verifiedEmail) {
      return (
        <Card className="mx-auto w-full max-w-md rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
          <CardHeader>
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="size-5" />
              <CardTitle className="text-xl tracking-tight">
                Email verified
              </CardTitle>
            </div>
            <CardDescription>
              Your account ({verifiedEmail}) is verified and ready.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Link
              href="/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              Continue to sign in
            </Link>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card className="mx-auto w-full max-w-md rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
        <CardHeader>
          <div className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-5" />
            <CardTitle className="text-xl tracking-tight">
              Verification failed
            </CardTitle>
          </div>
          <CardDescription>{errorMessage}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ResendVerificationForm initialEmail={params.email} />
          <Link
            href="/login"
            className="block text-center text-xs font-medium text-primary hover:underline"
          >
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mx-auto w-full max-w-md rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
      <CardHeader>
        <div className="flex items-center gap-2 text-primary">
          <MailCheck className="size-5" />
          <CardTitle className="text-xl tracking-tight">
            Check your inbox
          </CardTitle>
        </div>
        <CardDescription>
          {params.email
            ? `We sent a verification link to ${params.email}. Verify your email before signing in.`
            : "Verify your email address before signing in to your workspace."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {params.delivery === "failed" ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            Your workspace was created, but our email provider could not send
            the verification email just now. Use the button below to request a
            new verification email.
          </div>
        ) : null}
        {params.preview && process.env.NODE_ENV !== "production" ? (
          <div className="break-all rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Dev verification link:{" "}
            <a className="font-medium underline" href={params.preview}>
              {params.preview}
            </a>
          </div>
        ) : null}

        <ResendVerificationForm initialEmail={params.email} />

        <Link
          href="/login"
          className="block text-center text-xs font-medium text-primary hover:underline"
        >
          Back to sign in
        </Link>
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    pending?: string;
    email?: string;
    preview?: string;
    delivery?: string;
  }>;
}) {
  return (
    <AuthShell
      eyebrow="Email verification"
      title="Confirm your email to activate your workspace."
      description="Production workspaces require a verified owner email address before accessing staff operations."
    >
      <Suspense
        fallback={
          <div className="text-center text-sm text-muted-foreground">
            Checking verification status...
          </div>
        }
      >
        <VerifyEmailContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
