"use client";

import { AgreementStatus, ResidentStatus } from "@prisma/client";
import { Plus, Search, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  createResidentAction,
  type ResidentCreateFeedback,
} from "@/app/actions/residents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";

export interface ResidentListItem {
  id: string;
  propertyId: string;
  propertyName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: ResidentStatus;
  agreementStatus: AgreementStatus;
  hasPortalAccess: boolean;
  documentsCount: number;
  verifiedDocumentsCount: number;
  currentBedCode: string | null;
  currentRoomNumber: string | null;
  currentAllocationStatus: string | null;
  monthlyRent: string | null;
  depositAmount: string;
}

interface ResidentsDirectoryProps {
  canWrite: boolean;
  properties: Array<{ id: string; name: string }>;
  residents: ResidentListItem[];
}

const STATUS_BADGE: Record<
  ResidentStatus,
  "default" | "success" | "warning" | "secondary"
> = {
  PROSPECT: "secondary",
  ACTIVE: "success",
  NOTICE: "warning",
  CHECKED_OUT: "default",
};

export function ResidentsDirectory({
  canWrite,
  properties,
  residents,
}: ResidentsDirectoryProps) {
  const router = useRouter();
  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ResidentStatus>(
    "ALL",
  );
  const [search, setSearch] = useState("");
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [feedback, setFeedback] = useState<ResidentCreateFeedback>({});
  const [isPending, startTransition] = useTransition();

  const [form, setForm] = useState({
    propertyId: properties[0]?.id ?? "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    agreementStatus: AgreementStatus.PENDING as AgreementStatus,
    emergencyName: "",
    emergencyPhone: "",
    emergencyRelationship: "",
    documentType: "",
    documentLastFour: "",
    portalPassword: "",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return residents.filter((r) => {
      if (propertyFilter !== "ALL" && r.propertyId !== propertyFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && r.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const fullName = `${r.firstName} ${r.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.currentBedCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [residents, propertyFilter, statusFilter, search]);

  function handleOnboardSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setFeedback({});
    startTransition(async () => {
      const res = await createResidentAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setOnboardOpen(false);
        setForm({
          propertyId: properties[0]?.id ?? "",
          firstName: "",
          lastName: "",
          email: "",
          phone: "",
          agreementStatus: AgreementStatus.PENDING,
          emergencyName: "",
          emergencyPhone: "",
          emergencyRelationship: "",
          documentType: "",
          documentLastFour: "",
          portalPassword: "",
        });
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Residents</h1>
          <p className="text-sm text-muted-foreground">
            Manage onboarding, identity metadata, bed allocations, check-ins,
            and transfers.
          </p>
        </div>

        {canWrite && properties.length > 0 ? (
          <Button type="button" onClick={() => setOnboardOpen(true)}>
            <Plus className="size-4" />
            <span>Onboard resident</span>
          </Button>
        ) : null}
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by property"
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="ALL">All scoped properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "ALL",
                ResidentStatus.PROSPECT,
                ResidentStatus.ACTIVE,
                ResidentStatus.NOTICE,
                ResidentStatus.CHECKED_OUT,
              ] as const
            ).map((status) => (
              <Button
                key={status}
                type="button"
                size="sm"
                variant={statusFilter === status ? "default" : "outline"}
                onClick={() => setStatusFilter(status)}
              >
                {status === "ALL" ? "All statuses" : status.replace("_", " ")}
              </Button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, or bed..."
            className="pl-9"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="mx-auto size-8 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium">No residents found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust your search filters or onboard a new resident.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((resident) => (
            <Card key={resident.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {resident.firstName} {resident.lastName}
                    </CardTitle>
                    <CardDescription className="mt-1 text-xs">
                      {resident.propertyName} · {resident.email} ·{" "}
                      {resident.phone}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={STATUS_BADGE[resident.status]}>
                      {resident.status}
                    </Badge>
                    <Badge variant="outline">
                      Agreement: {resident.agreementStatus}
                    </Badge>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Bed</p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {resident.currentBedCode
                        ? `${resident.currentBedCode} (${resident.currentAllocationStatus})`
                        : "Unassigned"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Rent / mo</p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {resident.monthlyRent ? `₹${resident.monthlyRent}` : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Docs / Portal</p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {resident.verifiedDocumentsCount}/
                      {resident.documentsCount} verified ·{" "}
                      {resident.hasPortalAccess ? "Portal" : "No login"}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Link
                    href={`/residents/${resident.id}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Open profile &amp; bed allocation →
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={onboardOpen}
        onClose={() => setOnboardOpen(false)}
        title="Onboard resident"
        description="Create resident profile, emergency contact, optional ID metadata (last 4 only), and optional portal access."
      >
        <form onSubmit={handleOnboardSubmit} className="space-y-3">
          {feedback.status === "error" ? (
            <ToastBanner status="error" message={feedback.message} />
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="res-property">Property</Label>
              <select
                id="res-property"
                name="propertyId"
                value={form.propertyId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, propertyId: e.target.value }))
                }
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-agreement">Agreement status</Label>
              <select
                id="res-agreement"
                name="agreementStatus"
                value={form.agreementStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    agreementStatus: e.target.value as AgreementStatus,
                  }))
                }
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
              >
                <option value={AgreementStatus.PENDING}>PENDING</option>
                <option value={AgreementStatus.SIGNED}>SIGNED</option>
                <option value={AgreementStatus.WAIVED}>WAIVED</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="res-first">First name</Label>
              <Input
                id="res-first"
                name="firstName"
                required
                value={form.firstName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, firstName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-last">Last name</Label>
              <Input
                id="res-last"
                name="lastName"
                required
                value={form.lastName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, lastName: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="res-email">Email</Label>
              <Input
                id="res-email"
                name="email"
                type="email"
                required
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-phone">Phone</Label>
              <Input
                id="res-phone"
                name="phone"
                required
                value={form.phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, phone: e.target.value }))
                }
                placeholder="+91-9876543210"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="res-em-name">Emergency contact</Label>
              <Input
                id="res-em-name"
                name="emergencyName"
                required
                value={form.emergencyName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, emergencyName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-em-phone">Emergency phone</Label>
              <Input
                id="res-em-phone"
                name="emergencyPhone"
                required
                value={form.emergencyPhone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, emergencyPhone: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-em-rel">Relationship</Label>
              <Input
                id="res-em-rel"
                name="emergencyRelationship"
                required
                value={form.emergencyRelationship}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    emergencyRelationship: e.target.value,
                  }))
                }
                placeholder="Parent"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="res-doc-type">ID type (optional)</Label>
              <Input
                id="res-doc-type"
                name="documentType"
                value={form.documentType}
                onChange={(e) =>
                  setForm((f) => ({ ...f, documentType: e.target.value }))
                }
                placeholder="PASSPORT / PAN"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-doc-last4">Last 4 digits (optional)</Label>
              <Input
                id="res-doc-last4"
                name="documentLastFour"
                maxLength={4}
                value={form.documentLastFour}
                onChange={(e) =>
                  setForm((f) => ({ ...f, documentLastFour: e.target.value }))
                }
                placeholder="4821"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="res-portal-pass">
              Resident portal password (optional, min 8 chars)
            </Label>
            <Input
              id="res-portal-pass"
              name="portalPassword"
              type="password"
              value={form.portalPassword}
              onChange={(e) =>
                setForm((f) => ({ ...f, portalPassword: e.target.value }))
              }
              placeholder="Leave empty to invite later"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOnboardOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Onboard resident"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
