import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AcceptInviteForm } from "@/app/(auth)/invite/[token]/accept-invite-form";
import { AuthShell } from "@/components/layout/auth-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getInvitationPreview } from "@/modules/organizations/staff-service";

export const metadata: Metadata = {
  title: "Accept Invitation | HostelFlow",
};

async function InviteLookup({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const preview = await getInvitationPreview(token);

  if (!preview) {
    return (
      <Card className="mx-auto w-full max-w-md rounded-[1.5rem] border-white/80 bg-white/90 shadow-xl shadow-[#242343]/10">
        <CardHeader>
          <CardTitle className="text-xl tracking-tight">
            Invitation invalid or expired
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            This staff invitation link is either invalid, expired, or has
            already been used. Ask your organization owner or administrator to
            send a new invitation.
          </p>
          <Link
            href="/login"
            className="inline-block font-medium text-primary hover:underline"
          >
            Return to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <AcceptInviteForm
      token={token}
      email={preview.email}
      role={preview.role}
      organizationName={preview.organizationName}
      propertyNames={preview.propertyNames}
    />
  );
}

export default function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <AuthShell
      eyebrow="Team invitation"
      title="Join your team in one connected workspace."
      description="Activate your staff account to access assigned properties, daily operations, and resident workflows."
    >
      <Suspense
        fallback={
          <div className="text-center text-sm text-muted-foreground">
            Verifying invitation...
          </div>
        }
      >
        <InviteLookup params={params} />
      </Suspense>
    </AuthShell>
  );
}
