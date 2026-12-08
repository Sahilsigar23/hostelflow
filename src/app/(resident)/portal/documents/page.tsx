import type { Metadata } from "next";
import { Download } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalDocumentUploadForm } from "@/components/portal/document-upload-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/lib/money";
import {
  ForbiddenError,
  getAuthenticatedUser,
  resolveResidentContextForUser,
} from "@/lib/permissions";
import { getResidentDocumentsView } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Documents & Stay Details | Resident Portal",
};

async function PortalDocumentsContent() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let data;
  try {
    const ctx = await resolveResidentContextForUser(user);
    data = await getResidentDocumentsView(ctx);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      redirect("/login");
    }
    throw err;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Documents, Agreement &amp; Stay History
        </h1>
        <p className="text-sm text-muted-foreground">
          Review your verified identification metadata (masked last-4 digits
          only), emergency contact, and room/bed allocations.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agreement &amp; Profile</CardTitle>
            <CardDescription>{data.residentName}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Agreement Status</span>
              <Badge>{data.agreementStatus}</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Emergency Contact</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {data.emergencyContact ? (
              <div className="space-y-1">
                <p className="font-medium">{data.emergencyContact.name}</p>
                <p className="text-muted-foreground">
                  {data.emergencyContact.relationship} &middot;{" "}
                  {data.emergencyContact.phone}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">
                No emergency contact on file.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verified ID Metadata</CardTitle>
          <CardDescription>
            Files are stored privately with tenant and resident authorization
            checks and never exposed via public URLs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PortalDocumentUploadForm />
          {data.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No identification records added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {data.documents.map((doc) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                  key={doc.id}
                >
                  <div>
                    <span className="font-medium">{doc.type}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      ****{doc.lastFour}
                    </span>
                    {doc.fileName ? (
                      <p className="text-xs text-muted-foreground">
                        {doc.fileName} (
                        {doc.byteSize
                          ? `${Math.max(1, Math.round(doc.byteSize / 1024))} KB`
                          : "private file"}
                        )
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.hasFile ? (
                      <a
                        className={buttonVariants({
                          size: "sm",
                          variant: "outline",
                        })}
                        download
                        href={`/api/documents/${doc.id}`}
                      >
                        <Download className="mr-1 h-3.5 w-3.5" />
                        Download
                      </a>
                    ) : null}
                    <Badge variant="outline">{doc.verification}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bed Allocation History</CardTitle>
        </CardHeader>
        <CardContent>
          {data.allocations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No bed allocations recorded.
            </p>
          ) : (
            <div className="space-y-2">
              {data.allocations.map((a) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                  key={a.id}
                >
                  <div>
                    <span className="font-medium">
                      {a.buildingName} &middot; Room {a.roomNumber} &middot; Bed{" "}
                      {a.bedCode}
                    </span>
                    <p className="text-xs text-muted-foreground">
                      From {a.startDate}
                      {a.endDate ? ` to ${a.endDate}` : " (Current)"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-xs font-medium">
                      {formatINR(a.monthlyRent)}/mo
                    </span>
                    <Badge variant="outline">{a.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PortalDocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">
          Loading documents...
        </div>
      }
    >
      <PortalDocumentsContent />
    </Suspense>
  );
}
