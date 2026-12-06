import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AcceptInviteForm } from "@/app/(auth)/invite/[token]/accept-invite-form";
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
      <Card className="mx-auto w-full max-w-md">
        <CardHeader>
          <CardTitle>Invitation invalid or expired</CardTitle>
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
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">
            Verifying invitation...
          </div>
        }
      >
        <InviteLookup params={params} />
      </Suspense>
    </main>
  );
}
