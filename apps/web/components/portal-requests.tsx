"use client";

import { useEffect, useState } from "react";
import { PortalError, listDocumentRequests, type DocumentRequest } from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, PanelHeader, formatDate } from "@/components/portal-ui";

export function PortalRequests() {
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listDocumentRequests()
      .then((data) => setRequests(data.requests))
      .catch((err) => setError(err instanceof PortalError ? err.detail : "Could not load requests."));
  }, []);

  const open = requests.filter((item) => item.status === "open");
  const done = requests.filter((item) => item.status !== "open");

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}

      <Panel>
        <PanelHeader title="Open requests" description={`${open.length} outstanding`} />
        {open.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Nothing outstanding"
              description="When the practice needs documents or information from you, it appears here with a due date."
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {open.map((request) => (
              <li key={request.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-midnight">{request.title}</p>
                  <Badge tone={request.due_date && new Date(request.due_date) < new Date() ? "danger" : "warn"}>
                    {request.due_date ? `Due ${formatDate(request.due_date)}` : "Open"}
                  </Badge>
                </div>
                {request.items.length ? (
                  <ul className="mt-2 space-y-1">
                    {request.items.map((item) => (
                      <li key={item.id} className="flex items-center gap-2 text-sm text-muted">
                        <span
                          aria-hidden="true"
                          className={
                            item.fulfilled
                              ? "grid size-4 place-items-center rounded-full bg-[#2f6b3f] text-[9px] text-white"
                              : "size-4 rounded-full border border-line"
                          }
                        >
                          {item.fulfilled ? "✓" : ""}
                        </span>
                        <span className={item.fulfilled ? "line-through" : ""}>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {done.length ? (
        <Panel>
          <PanelHeader title="Completed" />
          <ul className="divide-y divide-line">
            {done.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-2 px-5 py-3">
                <p className="text-sm text-muted">{request.title}</p>
                <Badge tone="success">{request.status}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
