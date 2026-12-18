"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  FolderOpen,
  MessageSquare,
} from "lucide-react";
import {
  PortalError,
  getClientDashboard,
  getStaffDashboard,
  type ClientDashboard,
  type StaffDashboard,
} from "@/lib/portal-api";
import {
  Alert,
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  Skeleton,
  Stat,
  daysUntil,
  formatDate,
  formatDateTime,
} from "@/components/portal-ui";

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
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (error) return <Alert>{error}</Alert>;

  if (isStaff && staff) return <StaffHome data={staff} />;
  if (client) return <ClientHome data={client} />;
  return null;
}

function DueBadge({ due }: { due: string | null }) {
  const days = daysUntil(due);
  if (days === null) return <Badge tone="warn">No date</Badge>;
  if (days < 0) return <Badge tone="danger">Overdue {Math.abs(days)}d</Badge>;
  if (days === 0) return <Badge tone="danger">Due today</Badge>;
  if (days <= 7) return <Badge tone="warn">Due in {days}d</Badge>;
  return <Badge tone="neutral">Due {formatDate(due)}</Badge>;
}

function AttentionStrip({
  items,
}: {
  items: Array<{ id: string; title: string; due: string | null; href: string; kind: string }>;
}) {
  const overdue = items.filter((item) => (daysUntil(item.due) ?? 0) < 0);
  if (!items.length) return null;
  return (
    <Panel className="border-brass/40 bg-[#fdfbf5] p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle
          className={
            overdue.length
              ? "mt-0.5 size-5 shrink-0 text-clay"
              : "mt-0.5 size-5 shrink-0 text-[#8a5a12]"
          }
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-midnight">
            {overdue.length
              ? `${overdue.length} item${overdue.length === 1 ? "" : "s"} overdue`
              : "Needs your attention"}
          </p>
          <ul className="mt-2 space-y-1">
            {items.slice(0, 4).map((item) => (
              <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-midnight">{item.title}</span>
                <DueBadge due={item.due} />
                <Link
                  prefetch={false}
                  href={item.href}
                  className="text-xs font-semibold text-burgundy underline underline-offset-4"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

function ClientHome({ data }: { data: ClientDashboard }) {
  const attention = [
    ...data.requests
      .filter((item) => item.status === "open")
      .map((item) => ({
        id: item.id,
        title: item.title,
        due: item.due_date,
        href: "/portal/requests",
        kind: "request",
      })),
    ...data.tasks
      .filter((item) => item.status !== "done")
      .map((item) => ({
        id: item.id,
        title: item.title,
        due: item.due,
        href: "/portal/tasks",
        kind: "task",
      })),
  ];

  const nothingYet =
    data.counts.open_requests === 0 &&
    data.counts.open_tasks === 0 &&
    data.counts.documents === 0 &&
    data.counts.threads === 0 &&
    data.counts.upcoming_appointments === 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Requests" value={data.counts.open_requests} hint="Awaiting you" href="/portal/requests" />
        <Stat label="Tasks" value={data.counts.open_tasks} hint="Visible to you" href="/portal/tasks" />
        <Stat label="Documents" value={data.counts.documents} hint="Shared with you" href="/portal/documents" />
        <Stat label="Unread" value={data.unread_messages} hint="Messages" href="/portal/messages" />
      </div>

      <AttentionStrip items={attention} />

      {nothingYet ? (
        <EmptyState
          title="Nothing needs your attention yet"
          description="When the practice requests documents or messages you, it appears here. You can upload a file at any time."
          action={
            <Link
              prefetch={false}
              href="/portal/documents"
              className="inline-flex min-h-11 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white"
            >
              Upload a document
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Requests"
              description="What the practice is waiting on"
              action={
                <Link prefetch={false} href="/portal/requests" className="flex items-center gap-1 text-sm font-semibold text-burgundy">
                  View all <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            {data.requests.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">No open requests.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.requests.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-midnight">{item.title}</p>
                      <p className="text-xs text-muted">{item.client}</p>
                    </div>
                    <DueBadge due={item.due_date} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Messages"
              description={data.unread_messages ? `${data.unread_messages} unread` : undefined}
              action={
                <Link prefetch={false} href="/portal/messages" className="flex items-center gap-1 text-sm font-semibold text-burgundy">
                  Open <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            {data.threads.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">No messages yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.threads.map((item) => (
                  <li key={item.id} className="px-5 py-3">
                    <Link prefetch={false} href="/portal/messages" className="group block">
                      <p className="truncate text-sm font-medium text-midnight group-hover:text-burgundy">
                        {item.subject}
                      </p>
                      <p className="text-xs text-muted">
                        {item.client} · {formatDateTime(item.updated_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Recent documents"
              action={
                <Link prefetch={false} href="/portal/documents" className="flex items-center gap-1 text-sm font-semibold text-burgundy">
                  View all <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            {data.documents.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">No documents yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.documents.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 px-5 py-3">
                    <FolderOpen className="size-4 shrink-0 text-muted" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-midnight">{item.filename}</p>
                      <p className="text-xs text-muted">
                        {item.client} · {formatDate(item.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Upcoming appointments"
              action={
                <Link prefetch={false} href="/portal/appointments" className="flex items-center gap-1 text-sm font-semibold text-burgundy">
                  Book <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            {data.appointments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">No appointments booked.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.appointments.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex items-center gap-3">
                      <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-medium text-midnight">{formatDateTime(item.start_accra)}</p>
                        <p className="text-xs text-muted">
                          {item.mode === "video" ? "Video" : "In person"} · {item.client}
                        </p>
                      </div>
                    </div>
                    <Badge tone={item.status === "confirmed" ? "success" : "info"}>{item.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

function StaffHome({ data }: { data: StaffDashboard }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Clients" value={data.clients} href="/portal/clients" />
        <Stat label="Open requests" value={data.open_requests} href="/portal/requests" />
        <Stat label="Open tasks" value={data.open_tasks} href="/portal/tasks" />
        <Stat label="Documents" value={data.documents} href="/portal/documents" />
        <Stat label="Threads" value={data.threads} href="/portal/messages" />
      </div>

      <Panel>
        <PanelHeader
          title="Upcoming appointments"
          action={
            <Link prefetch={false} href="/portal/appointments" className="flex items-center gap-1 text-sm font-semibold text-burgundy">
              Manage <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        />
        {data.upcoming_appointments.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">No upcoming appointments.</p>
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

      <div className="grid gap-4 sm:grid-cols-3">
        <QuickLink href="/portal/clients" title="Clients" body="Browse every client and its companies." icon={FolderOpen} />
        <QuickLink href="/portal/messages" title="Messages" body="Answer clients and keep replies together." icon={MessageSquare} />
        <QuickLink href="/portal/tasks" title="Task board" body="Track open work and client-visible requests." icon={ClipboardList} />
      </div>
    </div>
  );
}

function QuickLink({
  href,
  title,
  body,
  icon: Icon,
}: {
  href: string;
  title: string;
  body: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className="group rounded-xl border border-line bg-white p-5 transition-colors hover:border-burgundy/30"
    >
      <Icon className="size-5 text-burgundy/60" aria-hidden="true" />
      <p className="mt-3 font-serif text-lg text-burgundy-deep">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-burgundy group-hover:underline">
        Open <ArrowRight className="size-3.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
