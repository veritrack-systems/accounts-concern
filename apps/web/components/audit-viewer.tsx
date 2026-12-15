"use client";

import { useEffect, useMemo, useState } from "react";
import { PortalError } from "@/lib/portal-api";
import { Alert, Badge, Panel, PanelHeader, formatDateTime } from "@/components/portal-ui";

type AuditEntry = {
  id: string;
  created_at: string;
  actor: string | null;
  actor_role: string;
  action: string;
  object_type: string;
  object_id: string;
  client: string | null;
  metadata?: Record<string, unknown>;
};

const ACTIONS = [
  "login.succeeded",
  "login.failed",
  "login.locked",
  "login.unlocked",
  "logout",
  "mfa.enrolled",
  "mfa.verified",
  "mfa.failed",
  "passkey.added",
  "passkey.removed",
  "user.invited",
  "user.permissions_changed",
  "document.uploaded",
  "document.viewed",
  "document.downloaded",
  "message.sent",
  "task.created",
  "appointment.created",
  "tax_rule.updated",
  "audit.exported",
];

const PAGE_SIZE = 25;

function toneFor(action: string): "danger" | "warn" | "success" | "info" | "neutral" {
  if (action.includes("failed") || action.includes("locked")) return "danger";
  if (action.includes("unlocked") || action.includes("mfa")) return "warn";
  if (action.startsWith("document") || action.startsWith("message")) return "info";
  if (action.includes("login.succeeded") || action.includes("verified")) return "success";
  return "neutral";
}

export function AuditViewer() {
  const [events, setEvents] = useState<AuditEntry[]>([]);
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const query = new URLSearchParams();
    if (action) query.set("action", action);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    fetch(`/api/portal/audit/${query.toString() ? `?${query}` : ""}`, {
      credentials: "same-origin",
    })
      .then(async (response) => {
        if (!response.ok) throw new PortalError(response.status, "The audit log could not be loaded.");
        const data = (await response.json()) as { events: AuditEntry[] };
        if (!cancelled) {
          setEvents(data.events);
          setPage(0);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof PortalError ? err.detail : "The audit log could not be loaded.");
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [action, from, to]);

  const pageCount = Math.max(1, Math.ceil(events.length / PAGE_SIZE));
  const visible = useMemo(
    () => events.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE),
    [events, page],
  );

  const exportHref = `/api/portal/audit/export/${(() => {
    const query = new URLSearchParams();
    if (action) query.set("action", action);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    return query.toString() ? `?${query}` : "";
  })()}`;

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}

      <Panel className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold text-midnight">
            Action
            <select
              className="mt-1 block min-h-10 rounded-md border border-line px-3 text-sm"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              <option value="">All actions</option>
              {ACTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-midnight">
            From
            <input
              type="date"
              className="mt-1 block min-h-10 rounded-md border border-line px-3 text-sm"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label className="text-sm font-semibold text-midnight">
            To
            <input
              type="date"
              className="mt-1 block min-h-10 rounded-md border border-line px-3 text-sm"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <div className="ml-auto">
            <a
              href={exportHref}
              className="inline-flex min-h-10 items-center rounded-sm border border-burgundy/30 px-4 text-sm font-semibold text-burgundy hover:bg-parchment"
            >
              Export CSV
            </a>
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Events"
          description={`${events.length} shown${pageCount > 1 ? ` · page ${page + 1} of ${pageCount}` : ""}`}
        />
        {loading ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-8 animate-pulse rounded bg-parchment" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">No events match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Time</th>
                  <th className="px-3 py-3 font-semibold">Actor</th>
                  <th className="px-3 py-3 font-semibold">Action</th>
                  <th className="px-5 py-3 font-semibold">Object</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((event) => (
                  <tr key={event.id} className="border-b border-line last:border-0">
                    <td className="whitespace-nowrap px-5 py-2.5 text-muted">{formatDateTime(event.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <p className="text-midnight">{event.actor ?? "—"}</p>
                      <p className="text-xs text-muted">{event.actor_role}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={toneFor(event.action)}>{event.action}</Badge>
                    </td>
                    <td className="px-5 py-2.5 text-muted">{event.object_type || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pageCount > 1 ? (
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              disabled={page === 0}
              className="rounded border border-line px-3 py-1.5 text-sm font-medium text-muted disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-muted">
              {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, events.length)} of {events.length}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
              disabled={page >= pageCount - 1}
              className="rounded border border-line px-3 py-1.5 text-sm font-medium text-muted disabled:opacity-40"
            >
              Next
            </button>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
