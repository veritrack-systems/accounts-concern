"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  PortalError,
  getClientDashboard,
  getStaffDashboard,
  type ClientDashboard,
  type StaffDashboard,
} from "@/lib/portal-api";
import { Badge, EmptyState, Panel, PanelHeader, Stat, formatDate, formatDateTime } from "@/components/portal-ui";

function useDashboard(isStaff: boolean) {
  const [client, setClient] = useState<ClientDashboard | null>(null);
  const [staff, setStaff] = useState<StaffDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = isStaff ? getStaffDashboard : getClientDashboard;
    load()
      .then((data) => {
        if (cancelled) return;
        if (isStaff) setStaff(data as StaffDashboard);
        else setClient(data as ClientDashboard);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof PortalError ? err.detail : "Could not load your overview.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  return { client, staff, error, loading };
}

export function PortalOverview({ isStaff }: { isStaff: boolean }) {
  const { client, staff, error, loading } = useDashboard(isStaff);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-line bg-white" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <Panel className="p-6">
        <p className="text-sm font-medium text-clay">{error}</p>
      </Panel>
    );
  }

  if (isStaff && staff) return <StaffHome data={staff} />;
  if (client) return <ClientHome data={client} />;
  return null;
}

function ClientHome({ data }: { data: ClientDashboard }) {
  const nothingYet =
    data.counts.open_requests === 0 &&
    data.counts.open_tasks === 0 &&
    data.counts.documents === 0 &&
    data.counts.threads === 0 &&
    data.counts.upcoming_appointments === 0;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Open requests" value={data.counts.open_requests} hint="Documents or information awaited" />
        <Stat label="Open tasks" value={data.counts.open_tasks} hint="Visible requests for you" />
        <Stat label="Documents" value={data.counts.documents} hint="Files shared with you" />
        <Stat label="Upcoming appointments" value={data.counts.upcoming_appointments} />
      </div>

      {nothingYet ? (
        <EmptyState
          title="Nothing needs your attention yet"
          description="When the practice requests documents or messages you, it appears here. You can upload a file at any time."
          action={
            <Link href="/portal/documents" className="inline-flex min-h-11 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white">
              Upload a document
            </Link>
          }
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Requests"
            description="What the practice is waiting on"
            action={<Link href="/portal/requests" className="text-sm font-semibold text-burgundy">View all</Link>}
          />
          {data.requests.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No open requests.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.requests.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-midnight">{item.title}</p>
                    <p className="text-xs text-muted">{item.client}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={item.due_date && new Date(item.due_date) < new Date() ? "danger" : "warn"}>
                      {item.due_date ? `Due ${formatDate(item.due_date)}` : "Open"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Recent documents"
            action={<Link href="/portal/documents" className="text-sm font-semibold text-burgundy">View all</Link>}
          />
          {data.documents.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No documents yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.documents.map((item) => (
                <li key={item.id} className="px-5 py-3">
                  <p className="truncate text-sm font-medium text-midnight">{item.filename}</p>
                  <p className="text-xs text-muted">{item.client} · {formatDate(item.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Messages"
            description={data.unread_messages ? `${data.unread_messages} unread` : undefined}
            action={<Link href="/portal/messages" className="text-sm font-semibold text-burgundy">Open</Link>}
          />
          {data.threads.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No messages yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.threads.map((item) => (
                <li key={item.id} className="px-5 py-3">
                  <p className="text-sm font-medium text-midnight">{item.subject}</p>
                  <p className="text-xs text-muted">{item.client} · {formatDateTime(item.updated_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Upcoming appointments"
            action={<Link href="/portal/appointments" className="text-sm font-semibold text-burgundy">Book</Link>}
          />
          {data.appointments.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No appointments booked.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.appointments.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-midnight">{formatDateTime(item.start_accra)}</p>
                    <p className="text-xs text-muted">{item.mode === "video" ? "Video" : "In person"} · {item.client}</p>
                  </div>
                  <Badge tone={item.status === "confirmed" ? "success" : "info"}>{item.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl text-burgundy-deep">Connect your accounting software</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Soon you will see live figures from your own ledger here. Nothing is connected yet.
            </p>
          </div>
          <span className="rounded-full bg-parchment px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Later release
          </span>
        </div>
      </Panel>
    </div>
  );
}

function StaffHome({ data }: { data: StaffDashboard }) {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Clients" value={data.clients} />
        <Stat label="Open requests" value={data.open_requests} />
        <Stat label="Open tasks" value={data.open_tasks} />
        <Stat label="Documents" value={data.documents} />
        <Stat label="Threads" value={data.threads} />
      </div>

      <Panel>
        <PanelHeader
          title="Upcoming appointments"
          action={<Link href="/portal/appointments" className="text-sm font-semibold text-burgundy">Manage</Link>}
        />
        {data.upcoming_appointments.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No upcoming appointments.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.upcoming_appointments.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <p className="text-sm font-medium text-midnight">{formatDateTime(item.start_utc)}</p>
                <Badge tone={item.status === "confirmed" ? "success" : "info"}>{item.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 sm:grid-cols-2">
        <QuickLink href="/portal/team" title="Team &amp; access" body="Invite colleagues and clients, and manage memberships." />
        <QuickLink href="/portal/tasks" title="Task board" body="Track open work and client-visible requests." />
      </div>
    </div>
  );
}

function QuickLink({ href, title, body }: { href: string; title: string; body: string }) {
  return (
    <Link href={href} className="group rounded-xl border border-line bg-white p-6 transition-colors hover:border-burgundy/30">
      <p className="font-serif text-lg text-burgundy-deep">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
      <span className="mt-3 inline-block text-sm font-semibold text-burgundy group-hover:underline">Open →</span>
    </Link>
  );
}
