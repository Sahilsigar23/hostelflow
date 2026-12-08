"use client";

import { MembershipStatus, StaffRole } from "@prisma/client";
import {
  Check,
  Copy,
  Link as LinkIcon,
  Plus,
  Search,
  ShieldBan,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { ActionFeedback } from "@/app/actions/organizations";
import {
  inviteStaffAction,
  reactivateStaffMemberAction,
  revokeStaffMemberAction,
  updateStaffAccessAction,
  type InviteActionFeedback,
} from "@/app/actions/staff";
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

export interface StaffMemberItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  status: MembershipStatus;
  assignedProperties: Array<{ id: string; name: string }>;
}

export interface PendingInviteItem {
  id: string;
  email: string;
  role: StaffRole;
  expiresAt: string;
  propertyNames: string[];
}

export interface AssignablePropertyOption {
  id: string;
  name: string;
}

interface StaffViewProps {
  currentUserId: string;
  actorRole: StaffRole;
  members: StaffMemberItem[];
  pendingInvitations: PendingInviteItem[];
  assignableProperties: AssignablePropertyOption[];
}

const INITIAL_INVITE: InviteActionFeedback = {};
const INITIAL_ACTION: ActionFeedback = {};

export function StaffView({
  currentUserId,
  actorRole,
  members,
  pendingInvitations,
  assignableProperties,
}: StaffViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  const [inviteState, setInviteState] = useState<InviteActionFeedback>({});
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<
    "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE"
  >("MAINTENANCE");
  const [invitePropIds, setInvitePropIds] = useState<string[]>(
    assignableProperties[0] ? [assignableProperties[0].id] : [],
  );

  const [editingMember, setEditingMember] = useState<StaffMemberItem | null>(
    null,
  );
  const [editRole, setEditRole] = useState<
    "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE"
  >("MAINTENANCE");
  const [editPropIds, setEditPropIds] = useState<string[]>([]);
  const [editState, setEditState] = useState<ActionFeedback>({});

  const [revokingMember, setRevokingMember] = useState<StaffMemberItem | null>(
    null,
  );
  const [actionFeedback, setActionFeedback] = useState<ActionFeedback>({});
  const [isPendingTransition, startTransition] = useTransition();

  function handleInviteSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await inviteStaffAction(INITIAL_INVITE, fd);
      setInviteState(res);
      if (res.status === "success") {
        setInviteOpen(false);
        setInviteEmail("");
        router.refresh();
      }
    });
  }

  function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingMember) return;
    const fd = new FormData(e.currentTarget);
    const targetId = editingMember.id;
    startTransition(async () => {
      const res = await updateStaffAccessAction(targetId, INITIAL_ACTION, fd);
      setEditState(res);
      if (res.status === "success") {
        setEditingMember(null);
        router.refresh();
      }
    });
  }

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q),
    );
  }, [members, search]);

  function openEditDialog(member: StaffMemberItem) {
    setEditingMember(member);
    setEditRole(
      member.role === StaffRole.OWNER
        ? "ADMINISTRATOR"
        : (member.role as "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE"),
    );
    setEditPropIds(member.assignedProperties.map((p) => p.id));
  }

  function toggleProperty(
    list: string[],
    setter: (next: string[]) => void,
    propId: string,
  ) {
    if (list.includes(propId)) {
      setter(list.filter((id) => id !== propId));
    } else {
      setter([...list, propId]);
    }
  }

  function handleRevokeConfirm() {
    if (!revokingMember) return;
    startTransition(async () => {
      const res = await revokeStaffMemberAction(revokingMember.id);
      setActionFeedback(res);
      if (res.status === "success") {
        setRevokingMember(null);
        router.refresh();
      }
    });
  }

  function handleReactivate(membershipId: string) {
    startTransition(async () => {
      const res = await reactivateStaffMemberAction(membershipId);
      setActionFeedback(res);
      if (res.status === "success") {
        router.refresh();
      }
    });
  }

  async function copyInviteLink(path: string) {
    try {
      const url = `${window.location.origin}${path}`;
      await navigator.clipboard.writeText(url);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    } catch {
      setCopiedPath(false);
    }
  }

  const assignableIdsSet = new Set(assignableProperties.map((p) => p.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Staff &amp; Access
          </h1>
          <p className="text-sm text-muted-foreground">
            Invite team members, scope property access, and revoke active
            sessions.
          </p>
        </div>
        <Button type="button" onClick={() => setInviteOpen(true)}>
          <Plus className="size-4" />
          <span>Invite staff</span>
        </Button>
      </div>

      <ToastBanner
        status={actionFeedback.status ?? editState.status ?? inviteState.status}
        message={
          actionFeedback.message ?? editState.message ?? inviteState.message
        }
      />

      {inviteState.invitePath ? (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <LinkIcon className="size-4 text-primary" />
              <span>Shareable Invitation Link</span>
            </CardTitle>
            <CardDescription className="text-xs">
              In-app link generated (no external email provider is enabled in
              MVP). Copy and share with the invited staff member.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code
              data-testid="generated-invite-path"
              className="flex-1 truncate rounded-md border border-border bg-background px-3 py-2 text-xs"
            >
              {inviteState.invitePath}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => copyInviteLink(inviteState.invitePath!)}
            >
              {copiedPath ? (
                <>
                  <Check className="size-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>Copy URL</span>
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search staff by name, email, or role..."
          className="pl-9"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team Memberships</CardTitle>
          <CardDescription>
            Revoking a staff member immediately invalidates active sessions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredMembers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No matching staff members found.
            </p>
          ) : (
            filteredMembers.map((member) => {
              const isSelf = member.userId === currentUserId;
              const isOwnerRow = member.role === StaffRole.OWNER;
              const hasOutsideScope =
                actorRole !== StaffRole.OWNER &&
                member.assignedProperties.some(
                  (p) => !assignableIdsSet.has(p.id),
                );
              const canManage = !isSelf && !isOwnerRow && !hasOutsideScope;

              return (
                <div
                  key={member.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">
                        {member.name}
                      </span>
                      <Badge variant="outline">{member.role}</Badge>
                      {member.status === MembershipStatus.ACTIVE ? (
                        <Badge variant="success">ACTIVE</Badge>
                      ) : (
                        <Badge variant="destructive">REVOKED</Badge>
                      )}
                      {isSelf ? <Badge variant="secondary">You</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {member.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Scope:{" "}
                      {isOwnerRow
                        ? "All organization properties"
                        : member.assignedProperties.length > 0
                          ? member.assignedProperties
                              .map((p) => p.name)
                              .join(", ")
                          : "No properties assigned"}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(member)}
                      >
                        <UserCog className="size-3.5" />
                        <span>Edit access</span>
                      </Button>

                      {member.status === MembershipStatus.ACTIVE ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setRevokingMember(member)}
                        >
                          <ShieldBan className="size-3.5" />
                          <span>Revoke</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isPendingTransition}
                          onClick={() => handleReactivate(member.id)}
                        >
                          <ShieldCheck className="size-3.5" />
                          <span>Reactivate</span>
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending Invitations</CardTitle>
          <CardDescription>
            Invitations expire after 7 days and grant access once accepted.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {pendingInvitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No pending invitations.
            </p>
          ) : (
            pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{inv.email}</span>
                    <Badge variant="outline">{inv.role}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Properties: {inv.propertyNames.join(", ")}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  Expires{" "}
                  {new Date(inv.expiresAt).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite staff member"
        description="Assign an individual account with least-privilege role and property scope."
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          {inviteState.status === "error" ? (
            <ToastBanner status="error" message={inviteState.message} />
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Staff email</Label>
            <Input
              id="invite-email"
              name="email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="warden@hostel.in"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-role">Role</Label>
            <select
              id="invite-role"
              name="role"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(
                  e.target.value as
                    "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE",
                )
              }
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value={StaffRole.ADMINISTRATOR}>Administrator</option>
              <option value={StaffRole.ACCOUNTANT}>Accountant</option>
              <option value={StaffRole.MAINTENANCE}>Maintenance</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label>Authorized properties</Label>
            <div className="space-y-2 rounded-lg border border-border p-3">
              {assignableProperties.map((prop) => (
                <label
                  key={prop.id}
                  className="flex items-center gap-2 text-sm text-foreground"
                >
                  <input
                    type="checkbox"
                    name="propertyIds"
                    value={prop.id}
                    checked={invitePropIds.includes(prop.id)}
                    onChange={() =>
                      toggleProperty(invitePropIds, setInvitePropIds, prop.id)
                    }
                    className="size-4 rounded border-input"
                  />
                  <span>{prop.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setInviteOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPendingTransition}>
              {isPendingTransition ? "Sending..." : "Create invitation"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={`Edit access: ${editingMember?.name ?? ""}`}
        description="Saving updates property scope and refreshes active user sessions."
      >
        {editingMember ? (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editState.status === "error" ? (
              <ToastBanner status="error" message={editState.message} />
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="edit-role">Role</Label>
              <select
                id="edit-role"
                name="role"
                disabled={actorRole !== StaffRole.OWNER}
                value={editRole}
                onChange={(e) =>
                  setEditRole(
                    e.target.value as
                      "ADMINISTRATOR" | "ACCOUNTANT" | "MAINTENANCE",
                  )
                }
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-2xs outline-none disabled:opacity-60"
              >
                <option value={StaffRole.ADMINISTRATOR}>Administrator</option>
                <option value={StaffRole.ACCOUNTANT}>Accountant</option>
                <option value={StaffRole.MAINTENANCE}>Maintenance</option>
              </select>
              {actorRole !== StaffRole.OWNER ? (
                <input type="hidden" name="role" value={editRole} />
              ) : null}
            </div>

            <div className="space-y-2">
              <Label>Assigned properties</Label>
              <div className="space-y-2 rounded-lg border border-border p-3">
                {assignableProperties.map((prop) => (
                  <label
                    key={prop.id}
                    className="flex items-center gap-2 text-sm text-foreground"
                  >
                    <input
                      type="checkbox"
                      name="propertyIds"
                      value={prop.id}
                      checked={editPropIds.includes(prop.id)}
                      onChange={() =>
                        toggleProperty(editPropIds, setEditPropIds, prop.id)
                      }
                      className="size-4 rounded border-input"
                    />
                    <span>{prop.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingMember(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPendingTransition}>
                {isPendingTransition ? "Saving..." : "Save access"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(revokingMember)}
        onClose={() => setRevokingMember(null)}
        title={`Revoke access for ${revokingMember?.name ?? ""}?`}
        description="This marks the staff membership as REVOKED and immediately invalidates all active sessions for this user."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setRevokingMember(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPendingTransition}
            onClick={handleRevokeConfirm}
          >
            {isPendingTransition ? "Revoking..." : "Confirm revoke"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
