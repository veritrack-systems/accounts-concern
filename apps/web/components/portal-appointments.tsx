"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  appointmentIcsPath,
  bookAppointment,
  listAppointments,
  updateAppointment,
  type PortalAppointment,
} from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, PanelHeader, formatDateTime } from "@/components/portal-ui";

function accraLocalInputToUtc(value: string): string {
  // value is "YYYY-MM-DDTHH:mm" interpreted as Africa/Accra (UTC+0, no DST).
  // Accra is UTC year-round, so the local wall time equals UTC.
  return `${value}:00Z`;
}

export function PortalAppointments({
  userClients,
  isStaff,
}: {
  userClients: Array<{ id: string; display_name: string }>;
  isStaff: boolean;
}) {
  const [items, setItems] = useState<PortalAppointment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [clientId, setClientId] = useState(userClients[0]?.id ?? "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [mode, setMode] = useState("video");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await listAppointments();
      setItems(data.appointments);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load appointments.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!clientId || !start || !end) {
      setError("Choose a client, a start and an end.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await bookAppointment({
        client: clientId,
        start: accraLocalInputToUtc(start),
        end: accraLocalInputToUtc(end),
        mode,
        notes,
      });
      setStart("");
      setEnd("");
      setNotes("");
      setShowForm(false);
      setNotice(isStaff ? "Appointment booked." : "Request sent. The practice will confirm.");
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not book the appointment.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(item: PortalAppointment, status: string) {
    setBusy(true);
    setError(null);
    try {
      await updateAppointment(item.id, { status });
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not update the appointment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowForm((value) => !value)}
          className="rounded-sm bg-burgundy px-4 py-2 text-sm font-semibold text-white"
        >
          {showForm ? "Cancel" : "Book a time"}
        </button>
      </div>

      {showForm ? (
        <Panel className="p-5">
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
            {userClients.length > 1 ? (
              <label className="text-sm font-semibold text-midnight">
                Client
                <select
                  className="mt-1 w-full rounded-md border border-line px-3 py-2"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                >
                  {userClients.map((item) => (
                    <option key={item.id} value={item.id}>{item.display_name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="text-sm font-semibold text-midnight">
              Starts (Africa/Accra)
              <input
                type="datetime-local"
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Ends (Africa/Accra)
              <input
                type="datetime-local"
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Mode
              <select
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={mode}
                onChange={(event) => setMode(event.target.value)}
              >
                <option value="video">Video</option>
                <option value="in-person">In person</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-midnight sm:col-span-2">
              Notes
              <textarea
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-burgundy px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isStaff ? "Confirm booking" : "Request time"}
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader title="Appointments" description={`${items.length} total`} />
        {items.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No appointments" description="Book a time to meet the practice." />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-midnight">{formatDateTime(item.start_accra)}</p>
                  <p className="text-xs text-muted">{item.mode === "video" ? "Video" : "In person"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      item.status === "confirmed"
                        ? "success"
                        : item.status === "cancelled"
                          ? "danger"
                          : "info"
                    }
                  >
                    {item.status}
                  </Badge>
                  <a
                    href={appointmentIcsPath(item.id)}
                    className="rounded border border-line px-2 py-1 text-xs font-medium text-muted hover:border-burgundy hover:text-burgundy"
                  >
                    Add to calendar
                  </a>
                  {isStaff && item.status === "requested" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(item, "confirmed")}
                      className="rounded bg-burgundy px-2 py-1 text-xs font-semibold text-white"
                    >
                      Confirm
                    </button>
                  ) : null}
                  {item.status !== "cancelled" && item.status !== "completed" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(item, "cancelled")}
                      className="rounded border border-clay/30 px-2 py-1 text-xs font-medium text-clay"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
