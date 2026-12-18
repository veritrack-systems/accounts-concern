"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  assignStaff,
  createClient,
  grantMembership,
  inviteUser,
  listAssignments,
  listClients,
  listMemberships,
  listUsers,
  revokeMembership,
  unassignStaff,
  unlockUser,
  updateUser,
  type PortalAssignment,
  type PortalClient,
  type PortalMembership,
  type PortalUserRecord,
} from "@/lib/portal-api";
import { Alert, Badge, Panel, PanelHeader, formatDateTime } from "@/components/portal-ui";

const ROLE_LABEL: Record<string, string> = {
  partner: "Partner",
  manager: "Manager",
  staff: "Staff",
  client: "Client",
};

import { mayManage } from "@/lib/portal-role";

// Clients first: the common case, and the only role every staff member may invite.
const INVITABLE_ROLES = ["client", "staff", "manager", "partner"];

export function PortalTeam({
  currentRole,
  canInvite,
  canManageAssignments,
  canCreateClients,
  canUnlock,
  currentUserId,
}: {
  currentRole: string;
  canInvite: boolean;
  canManageAssignments: boolean;
  canCreateClients: boolean;
  /** Only a partner may release a locked account. */
  canUnlock: boolean;
  currentUserId: string;
}) {
  const [users, setUsers] = useState<PortalUserRecord[]>([]);
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [memberships, setMemberships] = useState<PortalMembership[]>([]);
  const [assignments, setAssignments] = useState<PortalAssignment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showClient, setShowClient] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("client");
  const [clientName, setClientName] = useState("");
  const [clientType, setClientType] = useState("company");

  const load = useCallback(async () => {
    try {
      const [userData, clientData, memberData, assignmentData] = await Promise.all([
        listUsers(),
        listClients(),
        listMemberships(),
        canManageAssignments ? listAssignments() : Promise.resolve({ assignments: [] }),
      ]);
      setUsers(userData.users);
      setClients(clientData.clients);
      setMemberships(memberData.memberships);
      setAssignments(assignmentData.assignments);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load the team.");
    }
  }, [canManageAssignments]);

  useEffect(() => {
    void load();
  }, [load]);

  function describe(err: unknown, fallback: string) {
    return err instanceof PortalError ? err.detail : fallback;
  }

  async function onInvite(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await inviteUser({ email: email.trim(), name: name.trim(), role });
      setEmail("");
      setName("");
      setShowInvite(false);
      setNotice(
        role === "client"
          ? "Invitation sent. Grant the new client access to a client below once they have set a password."
          : "Invitation sent. They set a password, then add a second factor before the portal opens.",
      );
      await load();
    } catch (err) {
      setError(describe(err, "Could not send the invitation."));
    } finally {
      setBusy(false);
    }
  }

  async function onCreateClient(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createClient({ display_name: clientName.trim(), type: clientType });
      setClientName("");
      setShowClient(false);
      setNotice("Client created. Add its company details, then grant access.");
      await load();
    } catch (err) {
      setError(describe(err, "Could not create the client."));
    } finally {
      setBusy(false);
    }
  }

  async function onRoleChange(user: PortalUserRecord, nextRole: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateUser(user.id, { role: nextRole });
      await load();
    } catch (err) {
      setError(describe(err, "Could not change the role."));
    } finally {
      setBusy(false);
    }
  }

  async function onToggleActive(user: PortalUserRecord) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateUser(user.id, { is_active: !user.is_active });
      await load();
    } catch (err) {
      setError(describe(err, "Could not update the account."));
    } finally {
      setBusy(false);
    }
  }

  async function onUnlock(user: PortalUserRecord) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await unlockUser(user.id);
      await load();
    } catch (err) {
      setError(describe(err, "Could not unlock the account."));
    } finally {
      setBusy(false);
    }
  }

  async function onGrant(clientId: string, userId: string) {
    if (!userId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const match = users.find((item) => item.id === userId);
      await grantMembership(userId, clientId);
      setNotice(`Client access granted to ${match?.email ?? "that account"}.`);
      await load();
    } catch (err) {
      setError(describe(err, "Could not grant access."));
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(membership: PortalMembership) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await revokeMembership(membership.id);
      setNotice(`Access removed for ${membership.email}.`);
      await load();
    } catch (err) {
      setError(describe(err, "Could not remove access."));
    } finally {
      setBusy(false);
    }
  }

  async function onAssign(clientId: string, userId: string) {
    if (!userId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const match = users.find((item) => item.id === userId);
      await assignStaff(userId, clientId);
      setNotice(`${match?.email ?? "That account"} can now work on this client.`);
      await load();
    } catch (err) {
      setError(describe(err, "Could not assign the client."));
    } finally {
      setBusy(false);
    }
  }

  async function onUnassign(assignment: PortalAssignment) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await unassignStaff(assignment.id);
      await load();
    } catch (err) {
      setError(describe(err, "Could not remove the assignment."));
    } finally {
      setBusy(false);
    }
  }

  const staffUsers = users.filter((item) => item.role !== "client" && item.is_active);
  const assignable = staffUsers.filter((item) => item.role === "staff" || item.role === "manager");
  const clientUsers = users.filter((item) => item.role === "client");

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="flex flex-wrap justify-end gap-3">
        {canCreateClients ? (
          <button
            type="button"
            onClick={() => setShowClient((value) => !value)}
            className="rounded-sm border border-line px-4 py-2 text-sm font-semibold text-burgundy"
          >
            {showClient ? "Cancel" : "Create a client"}
          </button>
        ) : null}
        {canInvite ? (
          <button
            type="button"
            onClick={() => setShowInvite((value) => !value)}
            className="rounded-sm bg-burgundy px-4 py-2 text-sm font-semibold text-white"
          >
            {showInvite ? "Cancel" : "Invite a user"}
          </button>
        ) : null}
      </div>

      {showClient && canCreateClients ? (
        <Panel className="p-5">
          <form onSubmit={onCreateClient} className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold text-midnight sm:col-span-2">
              Display name
              <input
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                required
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Type
              <select
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={clientType}
                onChange={(event) => setClientType(event.target.value)}
              >
                <option value="company">Company</option>
                <option value="individual">Individual</option>
              </select>
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-burgundy px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                Create client
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      {showInvite && canInvite ? (
        <Panel className="p-5">
          <form onSubmit={onInvite} className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold text-midnight">
              Name
              <input
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Email
              <input
                type="email"
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Role
              <select
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                {INVITABLE_ROLES.filter((value) => mayManage(currentRole, value)).map((value) => (
                  <option key={value} value={value}>{ROLE_LABEL[value]}</option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-muted">
                You can invite roles below your own.
              </span>
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-burgundy px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                Send invitation
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel className="overflow-hidden">
        <PanelHeader title="Users" description={`${users.length} accounts`} />
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-5 py-3 font-semibold">Name</th>
                <th className="px-3 py-3 font-semibold">Role</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Last seen</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const isSelf = user.id === currentUserId;
                return (
                  <tr key={user.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium text-midnight">
                        {user.name || "—"}
                        {isSelf ? <span className="ml-2 text-xs text-muted">(you)</span> : null}
                      </p>
                      <p className="text-xs text-muted">{user.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      {mayManage(currentRole, user.role) && !isSelf ? (
                        <select
                          className="rounded border border-line px-2 py-1 text-sm"
                          value={user.role}
                          onChange={(event) => onRoleChange(user, event.target.value)}
                          disabled={busy}
                        >
                          {Object.entries(ROLE_LABEL)
                            .filter(([value]) => mayManage(currentRole, value))
                            .map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                      ) : (
                        <Badge>{ROLE_LABEL[user.role] ?? user.role}</Badge>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {!user.is_active ? <Badge tone="danger">Inactive</Badge> : null}
                        {user.is_locked ? <Badge tone="warn">Locked</Badge> : null}
                        {user.has_mfa ? <Badge tone="success">MFA</Badge> : <Badge>No MFA</Badge>}
                        {!user.is_email_verified ? <Badge tone="warn">Unconfirmed</Badge> : null}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {user.last_login ? formatDateTime(user.last_login) : "Never"}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        {user.is_locked && canUnlock ? (
                          <button
                            type="button"
                            onClick={() => onUnlock(user)}
                            disabled={busy}
                            className="rounded border border-line px-2 py-1 text-xs font-medium text-burgundy"
                          >
                            Unlock
                          </button>
                        ) : null}
                        {mayManage(currentRole, user.role) && !isSelf ? (
                          <button
                            type="button"
                            onClick={() => onToggleActive(user)}
                            disabled={busy}
                            className="rounded border border-line px-2 py-1 text-xs font-medium text-muted hover:border-burgundy hover:text-burgundy"
                          >
                            {user.is_active ? "Deactivate" : "Reactivate"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {canManageAssignments ? (
        <Panel>
          <PanelHeader
            title="Staff assignments"
            description="Which staff members can work on which clients. Partners see every client already."
          />
          <ul className="divide-y divide-line">
            {clients.map((client) => {
              const team = assignments.filter((item) => item.client === client.id);
              const available = assignable.filter(
                (user) => !team.some((assignment) => assignment.user === user.id),
              );
              return (
                <li key={client.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      prefetch={false}
                      href={`/portal/clients/${client.id}`}
                      className="font-medium text-midnight underline-offset-4 hover:text-burgundy hover:underline"
                    >
                      {client.display_name}
                    </Link>
                    {available.length ? (
                      <select
                        defaultValue=""
                        disabled={busy}
                        onChange={(event) => {
                          void onAssign(client.id, event.target.value);
                          event.target.value = "";
                        }}
                        className="rounded border border-line px-2 py-1 text-xs"
                      >
                        <option value="">Assign a staff member…</option>
                        {available.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.name || user.email} ({ROLE_LABEL[user.role]})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-muted">Every staff member is assigned.</p>
                    )}
                  </div>
                  {team.length === 0 ? (
                    <p className="mt-1 text-xs text-muted">
                      No staff assigned. Only partners can see this client.
                    </p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {team.map((assignment) => (
                        <li key={assignment.id}>
                          <span className="inline-flex items-center gap-1 rounded-full bg-parchment px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                            {assignment.email}
                            <button
                              type="button"
                              onClick={() => onUnassign(assignment)}
                              disabled={busy}
                              aria-label={`Remove ${assignment.email}`}
                              className="text-clay"
                            >
                              ×
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {clients.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">
              No clients yet. Create one with “Create a client” above.
            </p>
          ) : null}
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader title="Client access" description="Which client users can see which clients" />
        <ul className="divide-y divide-line">
          {clients.map((client) => {
            const members = memberships.filter((item) => item.client === client.id);
            const available = clientUsers.filter(
              (user) => !members.some((member) => member.user === user.id),
            );
            return (
              <li key={client.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    prefetch={false}
                    href={`/portal/clients/${client.id}`}
                    className="font-medium text-midnight underline-offset-4 hover:text-burgundy hover:underline"
                  >
                    {client.display_name}
                  </Link>
                  {canManageAssignments ? (
                    <select
                      defaultValue=""
                      disabled={busy || available.length === 0}
                      onChange={(event) => {
                        void onGrant(client.id, event.target.value);
                        event.target.value = "";
                      }}
                      className="rounded border border-line px-2 py-1 text-xs"
                    >
                      <option value="">
                        {available.length ? "Grant client access…" : "No unassigned client users"}
                      </option>
                      {available.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name || user.email}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                {members.length === 0 ? (
                  <p className="mt-1 text-xs text-muted">No client users have access yet.</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {members.map((member) => (
                      <li key={member.id}>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[11px] font-semibold text-[#2f4a6d]">
                          {member.email}
                          {canManageAssignments ? (
                            <button
                              type="button"
                              onClick={() => onRevoke(member)}
                              disabled={busy}
                              aria-label={`Revoke access for ${member.email}`}
                              className="text-clay"
                            >
                              ×
                            </button>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        {clients.length === 0 ? <p className="px-5 py-6 text-sm text-muted">No clients yet.</p> : null}
      </Panel>

      {clientUsers.length === 0 ? (
        <p className="text-xs text-muted">
          No client users yet. Invite one, then grant access to a client above.
        </p>
      ) : null}
    </div>
  );
}
