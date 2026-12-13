"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  grantMembership,
  inviteUser,
  listClients,
  listMemberships,
  listUsers,
  unlockUser,
  updateUser,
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

export function PortalTeam({ canInvite, canManageAssignments }: { canInvite: boolean; canManageAssignments: boolean }) {
  const [users, setUsers] = useState<PortalUserRecord[]>([]);
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [memberships, setMemberships] = useState<PortalMembership[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("client");

  const load = useCallback(async () => {
    try {
      const [userData, clientData, memberData] = await Promise.all([
        listUsers(),
        listClients(),
        listMemberships(),
      ]);
      setUsers(userData.users);
      setClients(clientData.clients);
      setMemberships(memberData.memberships);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load the team.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
      setNotice("Invitation sent. The link is single-use and expires in 24 hours.");
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not send the invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function onRoleChange(user: PortalUserRecord, nextRole: string) {
    setBusy(true);
    setError(null);
    try {
      await updateUser(user.id, { role: nextRole });
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not change the role.");
    } finally {
      setBusy(false);
    }
  }

  async function onToggleActive(user: PortalUserRecord) {
    setBusy(true);
    setError(null);
    try {
      await updateUser(user.id, { is_active: !user.is_active });
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not update the account.");
    } finally {
      setBusy(false);
    }
  }

  async function onUnlock(user: PortalUserRecord) {
    setBusy(true);
    setError(null);
    try {
      await unlockUser(user.id);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not unlock the account.");
    } finally {
      setBusy(false);
    }
  }

  async function onGrant(clientId: string) {
    const clientUserId = window.prompt(
      "Enter the client user's email. They must already have been invited.",
    );
    if (!clientUserId) return;
    const match = users.find((item) => item.email.toLowerCase() === clientUserId.trim().toLowerCase());
    if (!match) {
      setError("No user with that email. Invite them first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await grantMembership(match.id, clientId);
      setNotice(`Access granted to ${match.email}.`);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not grant access.");
    } finally {
      setBusy(false);
    }
  }

  const clientUsers = users.filter((item) => item.role === "client");

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {canInvite ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowInvite((value) => !value)}
            className="rounded-sm bg-burgundy px-4 py-2 text-sm font-semibold text-white"
          >
            {showInvite ? "Cancel" : "Invite a user"}
          </button>
        </div>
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
                <option value="client">Client</option>
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
              </select>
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

      <Panel>
        <PanelHeader title="Users" description={`${users.length} accounts`} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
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
              {users.map((user) => (
                <tr key={user.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-medium text-midnight">{user.name || "—"}</p>
                    <p className="text-xs text-muted">{user.email}</p>
                  </td>
                  <td className="px-3 py-3">
                    {canManageAssignments ? (
                      <select
                        className="rounded border border-line px-2 py-1 text-sm"
                        value={user.role}
                        onChange={(event) => onRoleChange(user, event.target.value)}
                        disabled={busy}
                      >
                        {Object.entries(ROLE_LABEL).map(([value, label]) => (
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
                    </div>
                  </td>
                  <td className="px-3 py-3 text-muted">{user.last_login ? formatDateTime(user.last_login) : "Never"}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      {user.is_locked ? (
                        <button
                          type="button"
                          onClick={() => onUnlock(user)}
                          disabled={busy}
                          className="rounded border border-line px-2 py-1 text-xs font-medium text-burgundy"
                        >
                          Unlock
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onToggleActive(user)}
                        disabled={busy}
                        className="rounded border border-line px-2 py-1 text-xs font-medium text-muted hover:border-burgundy hover:text-burgundy"
                      >
                        {user.is_active ? "Deactivate" : "Reactivate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Client access"
          description="Which client users can see which clients"
        />
        <ul className="divide-y divide-line">
          {clients.map((client) => {
            const members = memberships.filter((item) => item.client === client.id);
            return (
              <li key={client.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-midnight">{client.display_name}</p>
                  {canManageAssignments ? (
                    <button
                      type="button"
                      onClick={() => onGrant(client.id)}
                      disabled={busy}
                      className="rounded border border-line px-2 py-1 text-xs font-medium text-burgundy"
                    >
                      Grant client access
                    </button>
                  ) : null}
                </div>
                {members.length === 0 ? (
                  <p className="mt-1 text-xs text-muted">No client users have access yet.</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {members.map((member) => (
                      <li key={member.id}>
                        <Badge tone="info">{member.email}</Badge>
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
