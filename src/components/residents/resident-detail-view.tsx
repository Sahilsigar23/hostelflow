"use client";

import {
  AgreementStatus,
  AllocationStatus,
  DocumentVerification,
  ResidentStatus,
} from "@prisma/client";
import {
  ArrowLeft,
  ArrowRightLeft,
  BedDouble,
  CheckCircle2,
  Download,
  FileCheck,
  KeyRound,
  Plus,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  allocateOrReserveBedAction,
  cancelReservationAction,
  checkInAllocationAction,
  transferBedAction,
} from "@/app/actions/allocations";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  addResidentDocumentAction,
  enableResidentPortalAction,
  updateResidentAction,
  verifyResidentDocumentAction,
} from "@/app/actions/residents";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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

export interface ResidentDetailData {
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
  depositAmount: string;
  emergencyContact: {
    name: string;
    phone: string;
    relationship: string;
  } | null;
  documents: Array<{
    id: string;
    documentType: string;
    lastFour: string;
    fileName: string | null;
    mimeType: string | null;
    byteSize: number | null;
    hasFile: boolean;
    status: DocumentVerification;
    createdAt: string;
  }>;
  allocations: Array<{
    id: string;
    bedId: string;
    bedCode: string;
    roomNumber: string;
    roomTypeName: string;
    buildingName: string;
    floorName: string;
    status: AllocationStatus;
    startDate: string;
    endDate: string | null;
    monthlyRent: string;
    reason: string | null;
    checkedInAt: string | null;
    rulesAcknowledged: boolean;
  }>;
}

export interface SellableBedOption {
  id: string;
  propertyId: string;
  propertyName: string;
  code: string;
  roomNumber: string;
  roomTypeName: string;
  monthlyRent: string;
}

interface ResidentDetailViewProps {
  resident: ResidentDetailData;
  sellableBeds: SellableBedOption[];
  canWriteResidents: boolean;
  canWriteAllocations: boolean;
}

export function ResidentDetailView({
  resident,
  sellableBeds,
  canWriteResidents,
  canWriteAllocations,
}: ResidentDetailViewProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<ActionFeedback>({});
  const [isPending, startTransition] = useTransition();

  const samePropertyBeds = sellableBeds.filter(
    (b) => b.propertyId === resident.propertyId,
  );
  const openAllocation = resident.allocations.find(
    (a) =>
      a.status === AllocationStatus.ACTIVE ||
      a.status === AllocationStatus.RESERVED,
  );

  const today = new Date().toISOString().slice(0, 10);

  // Modals
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [cancelResOpen, setCancelResOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);

  // Forms
  const [profileForm, setProfileForm] = useState({
    firstName: resident.firstName,
    lastName: resident.lastName,
    phone: resident.phone,
    agreementStatus: resident.agreementStatus,
    emergencyName: resident.emergencyContact?.name ?? "",
    emergencyPhone: resident.emergencyContact?.phone ?? "",
    emergencyRelationship: resident.emergencyContact?.relationship ?? "",
  });

  const [allocBedId, setAllocBedId] = useState(samePropertyBeds[0]?.id ?? "");
  const [allocStartDate, setAllocStartDate] = useState(today);
  const [allocRent, setAllocRent] = useState(
    samePropertyBeds[0]?.monthlyRent ?? "",
  );
  const [allocReason, setAllocReason] = useState("");
  const [immediateCheckIn, setImmediateCheckIn] = useState(false);
  const [allocRulesAck, setAllocRulesAck] = useState(false);

  const [checkInRulesAck, setCheckInRulesAck] = useState(false);

  const [transferBedId, setTransferBedId] = useState(sellableBeds[0]?.id ?? "");
  const [transferDate, setTransferDate] = useState(today);
  const [transferRent, setTransferRent] = useState(
    sellableBeds[0]?.monthlyRent ?? "",
  );
  const [transferReason, setTransferReason] = useState("");

  const [docType, setDocType] = useState("");
  const [docLastFour, setDocLastFour] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [portalPassword, setPortalPassword] = useState("");

  function handleAllocBedChange(nextId: string) {
    setAllocBedId(nextId);
    const bed = samePropertyBeds.find((b) => b.id === nextId);
    if (bed) setAllocRent(bed.monthlyRent);
  }

  function handleTransferBedChange(nextId: string) {
    setTransferBedId(nextId);
    const bed = sellableBeds.find((b) => b.id === nextId);
    if (bed) setTransferRent(bed.monthlyRent);
  }

  function submitProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateResidentAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  function submitAllocation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await allocateOrReserveBedAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setAllocateOpen(false);
        router.refresh();
      }
    });
  }

  function confirmCheckIn() {
    if (!openAllocation) return;
    startTransition(async () => {
      const res = await checkInAllocationAction(
        resident.id,
        openAllocation.id,
        checkInRulesAck,
      );
      setFeedback(res);
      if (res.status === "success") {
        setCheckInOpen(false);
        router.refresh();
      }
    });
  }

  function confirmCancelReservation() {
    if (!openAllocation) return;
    startTransition(async () => {
      const res = await cancelReservationAction(resident.id, openAllocation.id);
      setFeedback(res);
      if (res.status === "success") {
        setCancelResOpen(false);
        router.refresh();
      }
    });
  }

  function submitTransfer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await transferBedAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setTransferOpen(false);
        setTransferReason("");
        router.refresh();
      }
    });
  }

  function submitDocument(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      if (docFile) {
        const uploadFd = new FormData();
        uploadFd.set("residentId", resident.id);
        uploadFd.set("documentType", docType);
        uploadFd.set("lastFour", docLastFour);
        uploadFd.set("file", docFile);
        const resp = await fetch("/api/documents/upload", {
          method: "POST",
          body: uploadFd,
        });
        const payload = (await resp.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!resp.ok) {
          setFeedback({
            status: "error",
            message: payload.error ?? "Document upload failed.",
          });
          return;
        }
        setFeedback({
          status: "success",
          message: "Private document uploaded and metadata recorded.",
        });
        setDocOpen(false);
        setDocType("");
        setDocLastFour("");
        setDocFile(null);
        router.refresh();
        return;
      }

      const res = await addResidentDocumentAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setDocOpen(false);
        setDocType("");
        setDocLastFour("");
        setDocFile(null);
        router.refresh();
      }
    });
  }

  function handleVerifyDoc(
    documentId: string,
    status: "VERIFIED" | "REJECTED",
  ) {
    startTransition(async () => {
      const res = await verifyResidentDocumentAction(
        resident.id,
        documentId,
        status,
      );
      setFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  function submitPortalEnable(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await enableResidentPortalAction(fd);
      setFeedback(res);
      if (res.status === "success") {
        setPortalOpen(false);
        setPortalPassword("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/residents"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to residents</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {resident.firstName} {resident.lastName}
            </h1>
            <Badge>{resident.status}</Badge>
            <Badge variant="outline">
              Agreement: {resident.agreementStatus}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {resident.propertyName} · {resident.email} · {resident.phone}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            className={buttonVariants({ variant: "outline" })}
            href={`/payments/ledger/${resident.id}`}
          >
            <span>Financial ledger</span>
          </Link>
          {canWriteResidents && !resident.hasPortalAccess ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPortalOpen(true)}
            >
              <KeyRound className="size-4" />
              <span>Enable portal login</span>
            </Button>
          ) : (
            <Badge variant={resident.hasPortalAccess ? "success" : "secondary"}>
              {resident.hasPortalAccess
                ? "Portal Login Active"
                : "No Portal Login"}
            </Badge>
          )}
        </div>
      </div>

      <ToastBanner status={feedback.status} message={feedback.message} />

      {/* Current Allocation & Stay Actions */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BedDouble className="size-4 text-primary" />
                <span>Current Bed Allocation</span>
              </CardTitle>
              <CardDescription>
                Reserve, check in with rules acknowledgement, or transfer beds
                atomically.
              </CardDescription>
            </div>

            {canWriteAllocations ? (
              <div className="flex flex-wrap gap-2">
                {!openAllocation &&
                resident.status !== ResidentStatus.CHECKED_OUT ? (
                  <Button
                    type="button"
                    disabled={samePropertyBeds.length === 0}
                    onClick={() => setAllocateOpen(true)}
                  >
                    <Plus className="size-4" />
                    <span>Allocate / reserve bed</span>
                  </Button>
                ) : null}

                {openAllocation?.status === AllocationStatus.RESERVED ? (
                  <>
                    <Button type="button" onClick={() => setCheckInOpen(true)}>
                      <CheckCircle2 className="size-4" />
                      <span>Check in</span>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setCancelResOpen(true)}
                    >
                      <XCircle className="size-4" />
                      <span>Cancel hold</span>
                    </Button>
                  </>
                ) : null}

                {openAllocation?.status === AllocationStatus.ACTIVE ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={sellableBeds.length === 0}
                    onClick={() => setTransferOpen(true)}
                  >
                    <ArrowRightLeft className="size-4" />
                    <span>Transfer bed</span>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </CardHeader>

        <CardContent>
          {openAllocation ? (
            <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Bed &amp; Room</p>
                <p className="mt-1 font-semibold">
                  {openAllocation.bedCode} (Room {openAllocation.roomNumber})
                </p>
                <p className="text-xs text-muted-foreground">
                  {openAllocation.buildingName} · {openAllocation.floorName}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Status</p>
                <div className="mt-1">
                  <Badge
                    variant={
                      openAllocation.status === AllocationStatus.ACTIVE
                        ? "success"
                        : "warning"
                    }
                  >
                    {openAllocation.status}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Monthly Rent</p>
                <p className="mt-1 font-semibold">
                  ₹{openAllocation.monthlyRent}
                </p>
                <p className="text-xs text-muted-foreground">
                  Deposit held: ₹{resident.depositAmount}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Effective From</p>
                <p className="mt-1 font-semibold">{openAllocation.startDate}</p>
                <p className="text-xs text-muted-foreground">
                  {openAllocation.checkedInAt
                    ? `Checked in (${openAllocation.rulesAcknowledged ? "Rules ack." : "Pending"})`
                    : "Awaiting arrival check-in"}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {samePropertyBeds.length === 0
                ? "No sellable vacant beds available in this property right now."
                : "No active or reserved bed allocation. Use Allocate / reserve bed above."}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile & Emergency Contact */}
        <Card>
          <CardHeader>
            <CardTitle>Profile &amp; Emergency Contact</CardTitle>
            <CardDescription>
              Keep contact details and agreement status current.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitProfile} className="space-y-3">
              <input type="hidden" name="residentId" value={resident.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-first">First name</Label>
                  <Input
                    id="edit-first"
                    name="firstName"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.firstName}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        firstName: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-last">Last name</Label>
                  <Input
                    id="edit-last"
                    name="lastName"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.lastName}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        lastName: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-phone">Phone</Label>
                  <Input
                    id="edit-phone"
                    name="phone"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm((f) => ({ ...f, phone: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-agreement">Agreement status</Label>
                  <select
                    id="edit-agreement"
                    name="agreementStatus"
                    disabled={!canWriteResidents}
                    value={profileForm.agreementStatus}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        agreementStatus: e.target.value as AgreementStatus,
                      }))
                    }
                    className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none disabled:opacity-60"
                  >
                    <option value={AgreementStatus.PENDING}>PENDING</option>
                    <option value={AgreementStatus.SIGNED}>SIGNED</option>
                    <option value={AgreementStatus.WAIVED}>WAIVED</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-em-name">Emergency contact</Label>
                  <Input
                    id="edit-em-name"
                    name="emergencyName"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.emergencyName}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        emergencyName: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-em-phone">Emergency phone</Label>
                  <Input
                    id="edit-em-phone"
                    name="emergencyPhone"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.emergencyPhone}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        emergencyPhone: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-em-rel">Relationship</Label>
                  <Input
                    id="edit-em-rel"
                    name="emergencyRelationship"
                    required
                    disabled={!canWriteResidents}
                    value={profileForm.emergencyRelationship}
                    onChange={(e) =>
                      setProfileForm((f) => ({
                        ...f,
                        emergencyRelationship: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              {canWriteResidents ? (
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Saving..." : "Save profile"}
                </Button>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {/* Identity Document Metadata */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck className="size-4 text-primary" />
                  <span>Verification Documents (Metadata)</span>
                </CardTitle>
                <CardDescription>
                  Stores document type and last 4 characters only for privacy.
                </CardDescription>
              </div>
              {canWriteResidents ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDocOpen(true)}
                >
                  <Plus className="size-3.5" />
                  <span>Add ID</span>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {resident.documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No document verification records yet.
              </p>
            ) : (
              resident.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {doc.documentType}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ending in ****{doc.lastFour}
                      </span>
                      <Badge
                        variant={
                          doc.status === DocumentVerification.VERIFIED
                            ? "success"
                            : doc.status === DocumentVerification.REJECTED
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {doc.status}
                      </Badge>
                    </div>
                    {doc.fileName ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {doc.fileName} (
                        {doc.byteSize
                          ? `${Math.max(1, Math.round(doc.byteSize / 1024))} KB`
                          : "private file"}
                        )
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {doc.hasFile ? (
                      <a
                        className={buttonVariants({
                          size: "xs",
                          variant: "outline",
                        })}
                        download
                        href={`/api/documents/${doc.id}`}
                      >
                        <Download className="mr-1 size-3" />
                        Download
                      </a>
                    ) : null}
                    {canWriteResidents ? (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleVerifyDoc(doc.id, "VERIFIED")}
                        >
                          Verify
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleVerifyDoc(doc.id, "REJECTED")}
                        >
                          Reject
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stay Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Stay &amp; Allocation History</CardTitle>
          <CardDescription>
            Auditable record of reservations, check-ins, and bed transfers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {resident.allocations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No allocations recorded yet.
            </p>
          ) : (
            resident.allocations.map((alloc) => (
              <div
                key={alloc.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      Bed {alloc.bedCode} (Room {alloc.roomNumber})
                    </span>
                    <Badge variant="outline">{alloc.status}</Badge>
                    <span className="text-xs font-medium">
                      ₹{alloc.monthlyRent}/mo
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {alloc.startDate}
                    {alloc.endDate ? ` → ${alloc.endDate}` : " → Current"}
                    {alloc.reason ? ` · ${alloc.reason}` : ""}
                  </p>
                </div>
                {alloc.checkedInAt ? (
                  <span className="text-xs text-muted-foreground">
                    Checked in{" "}
                    {new Date(alloc.checkedInAt).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Allocate / Reserve Bed Modal */}
      <Dialog
        open={allocateOpen}
        onClose={() => setAllocateOpen(false)}
        title="Allocate or reserve bed"
        description="Only sellable vacant beds in the resident's property are eligible."
      >
        <form onSubmit={submitAllocation} className="space-y-4">
          <input type="hidden" name="residentId" value={resident.id} />

          <div className="space-y-1.5">
            <Label htmlFor="alloc-bed">Vacant sellable bed</Label>
            <select
              id="alloc-bed"
              name="bedId"
              value={allocBedId}
              onChange={(e) => handleAllocBedChange(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
            >
              {samePropertyBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — Room {b.roomNumber} ({b.roomTypeName}) · ₹
                  {b.monthlyRent}/mo
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="alloc-start">Effective start date</Label>
              <Input
                id="alloc-start"
                name="startDate"
                type="date"
                required
                value={allocStartDate}
                onChange={(e) => setAllocStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alloc-rent">Monthly rent (₹)</Label>
              <Input
                id="alloc-rent"
                name="monthlyRent"
                required
                value={allocRent}
                onChange={(e) => setAllocRent(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alloc-reason">Note / reason (optional)</Label>
            <Input
              id="alloc-reason"
              name="reason"
              value={allocReason}
              onChange={(e) => setAllocReason(e.target.value)}
              placeholder="Initial move-in"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="immediateCheckIn"
              checked={immediateCheckIn}
              onChange={(e) => setImmediateCheckIn(e.target.checked)}
              className="size-4 rounded border-input"
            />
            <span>Check in immediately (requires rules acknowledgement)</span>
          </label>

          {immediateCheckIn ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="rulesAcknowledged"
                checked={allocRulesAck}
                onChange={(e) => setAllocRulesAck(e.target.checked)}
                className="size-4 rounded border-input"
              />
              <span>Resident has acknowledged hostel rules &amp; policies</span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAllocateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Processing..."
                : immediateCheckIn
                  ? "Confirm check-in"
                  : "Reserve bed"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Check-In Modal for Reserved Allocation */}
      <Dialog
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title={`Confirm check-in to Bed ${openAllocation?.bedCode ?? ""}`}
        description="Converting a reservation to an active stay begins occupancy."
      >
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={checkInRulesAck}
              onChange={(e) => setCheckInRulesAck(e.target.checked)}
              className="size-4 rounded border-input"
            />
            <span>Resident acknowledged hostel rules and key handover</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCheckInOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending || !checkInRulesAck}
              onClick={confirmCheckIn}
            >
              {isPending ? "Checking in..." : "Complete check-in"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Cancel Reservation Modal */}
      <Dialog
        open={cancelResOpen}
        onClose={() => setCancelResOpen(false)}
        title="Cancel bed reservation?"
        description="Cancelling releases the bed hold to sellable vacant while preserving the audit record."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setCancelResOpen(false)}
          >
            Keep hold
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={confirmCancelReservation}
          >
            {isPending ? "Cancelling..." : "Cancel reservation"}
          </Button>
        </div>
      </Dialog>

      {/* Transfer Bed Modal */}
      <Dialog
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer resident to another bed"
        description="If the target bed becomes unavailable, the previous allocation remains intact."
      >
        <form onSubmit={submitTransfer} className="space-y-4">
          <input type="hidden" name="residentId" value={resident.id} />

          <div className="space-y-1.5">
            <Label htmlFor="transfer-bed">Target vacant sellable bed</Label>
            <select
              id="transfer-bed"
              name="targetBedId"
              value={transferBedId}
              onChange={(e) => handleTransferBedChange(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none"
            >
              {sellableBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.propertyName} · {b.code} (Room {b.roomNumber}) · ₹
                  {b.monthlyRent}/mo
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="transfer-date">Effective date</Label>
              <Input
                id="transfer-date"
                name="effectiveDate"
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="transfer-rent">New monthly rent (₹)</Label>
              <Input
                id="transfer-rent"
                name="monthlyRent"
                required
                value={transferRent}
                onChange={(e) => setTransferRent(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="transfer-reason">Reason for transfer</Label>
            <Input
              id="transfer-reason"
              name="reason"
              required
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Upgraded to single sharing room"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTransferOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Transferring..." : "Confirm transfer"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Add Document Metadata Modal */}
      <Dialog
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Record ID verification metadata"
        description="Store document type and only the last 2–4 characters for privacy compliance."
      >
        <form onSubmit={submitDocument} className="space-y-4">
          <input type="hidden" name="residentId" value={resident.id} />
          <div className="space-y-1.5">
            <Label htmlFor="add-doc-type">Document type</Label>
            <Input
              id="add-doc-type"
              name="documentType"
              required
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              placeholder="PASSPORT / DRIVING_LICENSE"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-doc-last4">Last 4 characters</Label>
            <Input
              id="add-doc-last4"
              name="lastFour"
              required
              maxLength={4}
              value={docLastFour}
              onChange={(e) => setDocLastFour(e.target.value)}
              placeholder="4821"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-doc-file">
              Private file (optional, PDF/JPG/PNG/WEBP max 4 MB)
            </Label>
            <Input
              id="add-doc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDocOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Save metadata"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Enable Portal Login Modal */}
      <Dialog
        open={portalOpen}
        onClose={() => setPortalOpen(false)}
        title="Enable resident self-service portal"
        description={`Create portal login credentials for ${resident.email}.`}
      >
        <form onSubmit={submitPortalEnable} className="space-y-4">
          <input type="hidden" name="residentId" value={resident.id} />
          <div className="space-y-1.5">
            <Label htmlFor="enable-portal-pw">Initial password</Label>
            <Input
              id="enable-portal-pw"
              name="password"
              type="password"
              required
              minLength={8}
              value={portalPassword}
              onChange={(e) => setPortalPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPortalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Enabling..." : "Enable login"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
