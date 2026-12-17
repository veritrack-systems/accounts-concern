"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardList, Upload } from "lucide-react";
import {
  PortalError,
  fulfilRequestItem,
  listDocumentRequests,
  uploadDocument,
  type DocumentRequest,
} from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, PanelHeader, Skeleton, daysUntil, formatDate } from "@/components/portal-ui";

/**
 * The client's requested-documents checklist.
 *
 * A request with items is actionable: each item takes an upload and is ticked
 * off in one step. ``DocumentRequestItem.fulfil`` existed on the server with no
 * caller, so this screen used to be a read-only list.
 */
export function PortalRequests({ uploadClients }: { uploadClients: string[] }) {
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await listDocumentRequests();
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onUpload(request: DocumentRequest, itemId: string, itemLabel: string, file: File) {
    if (!uploadClients.includes(request.client)) {
      setError("Your access to this client does not allow uploads.");
      return;
    }
    setBusyItem(itemId);
    setError(null);
    setNotice(null);
    try {
      const form = new FormData();
      form.set("client", request.client);
      form.set("file", file);
      form.set("category", "general");
      const uploaded = await uploadDocument(form);
      await fulfilRequestItem(itemId, uploaded.document.id);
      setNotice(`${itemLabel} marked as provided.`);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "The upload did not complete.");
    } finally {
      setBusyItem(null);
    }
  }

  const open = requests.filter((item) => item.status === "open");
  const done = requests.filter((item) => item.status !== "open");

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <Panel>
          <PanelHeader title="Open requests" description={`${open.length} outstanding`} />
          {open.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<ClipboardList className="size-7" />}
                title="Nothing outstanding"
                description="When the practice needs documents or information from you, it appears here with a due date."
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {open.map((request) => {
                const days = daysUntil(request.due_date);
                return (
                  <li key={request.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-midnight">{request.title}</p>
                      <Badge tone={days !== null && days < 0 ? "danger" : "warn"}>
                        {request.due_date
                          ? days !== null && days < 0
                            ? `Overdue by ${Math.abs(days)}d`
                            : days === 0
                              ? "Due today"
                              : `Due ${formatDate(request.due_date)}`
                          : "Open"}
                      </Badge>
                    </div>
                    {request.description ? (
                      <p className="mt-1 text-sm text-muted">{request.description}</p>
                    ) : null}
                    {request.items.length ? (
                      <ul className="mt-3 space-y-2">
                        {request.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2"
                          >
                            <span className="flex items-center gap-2 text-sm">
                              <span
                                aria-hidden="true"
                                className={
                                  item.fulfilled
                                    ? "grid size-4 shrink-0 place-items-center rounded-full bg-[#2f6b3f] text-[9px] text-white"
                                    : "size-4 shrink-0 rounded-full border border-line"
                                }
                              >
                                {item.fulfilled ? "✓" : ""}
                              </span>
                              <span className={item.fulfilled ? "text-muted line-through" : "text-midnight"}>
                                {item.label}
                              </span>
                            </span>
                            {!item.fulfilled && uploadClients.includes(request.client) ? (
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-xs font-medium text-burgundy hover:border-burgundy">
                                {busyItem === item.id ? (
                                  "Uploading…"
                                ) : (
                                  <>
                                    <Upload className="size-3" aria-hidden="true" />
                                    Provide file
                                  </>
                                )}
                                <input
                                  type="file"
                                  className="sr-only"
                                  disabled={busyItem !== null}
                                  onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    if (file) void onUpload(request, item.id, item.label, file);
                                    event.target.value = "";
                                  }}
                                />
                              </label>
                            ) : item.fulfilled ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2f6b3f]">
                                <Check className="size-3" aria-hidden="true" /> Provided
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {done.length ? (
        <Panel>
          <PanelHeader title="Completed" description={`${done.length} closed`} />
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
