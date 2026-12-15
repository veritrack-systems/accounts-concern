"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PortalError,
  createThread,
  getThread,
  listClients,
  listDocuments,
  listThreads,
  sendMessage,
  type PortalDocument,
  type PortalMessage,
  type PortalThread,
} from "@/lib/portal-api";
import {
  Alert,
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  formatDateTime,
} from "@/components/portal-ui";

export function PortalMessages({
  userClients,
}: {
  userClients: Array<{ id: string; display_name: string }>;
}) {
  const [threads, setThreads] = useState<PortalThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PortalMessage[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachments, setAttachments] = useState<PortalDocument[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [clientId, setClientId] = useState(userClients[0]?.id ?? "");
  const [clientNames, setClientNames] = useState<Record<string, string>>(
    Object.fromEntries(userClients.map((item) => [item.id, item.display_name])),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listClients()
      .then((data) =>
        setClientNames(Object.fromEntries(data.clients.map((item) => [item.id, item.display_name]))),
      )
      .catch(() => undefined);
  }, []);

  const loadThreads = useCallback(async () => {
    try {
      const data = await listThreads();
      setThreads(data.threads);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load messages.");
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const openThread = useCallback(async (id: string) => {
    setActiveId(id);
    setSelectedDocs([]);
    setError(null);
    try {
      const data = await getThread(id);
      setMessages(data.messages);
      const threadClient = data.thread.client;
      const docs = await listDocuments(threadClient);
      setAttachments(docs.documents);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not open the thread.");
    }
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function onSend(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim() || !activeId) return;
    setBusy(true);
    setError(null);
    try {
      await sendMessage(activeId, body.trim(), selectedDocs);
      setBody("");
      setSelectedDocs([]);
      await openThread(activeId);
      await loadThreads();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Your message was not sent.");
    } finally {
      setBusy(false);
    }
  }

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!subject.trim() || !clientId) return;
    setBusy(true);
    setError(null);
    try {
      const data = await createThread(clientId, subject.trim());
      setSubject("");
      setComposing(false);
      await loadThreads();
      await openThread(data.thread.id);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not start the thread.");
    } finally {
      setBusy(false);
    }
  }

  const active = threads.find((item) => item.id === activeId);

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Panel className="flex max-h-[70vh] flex-col">
          <PanelHeader
            title="Conversations"
            action={
              <button
                type="button"
                onClick={() => setComposing((value) => !value)}
                className="rounded-sm bg-burgundy px-3 py-1.5 text-xs font-semibold text-white"
              >
                {composing ? "Cancel" : "New"}
              </button>
            }
          />
          {composing ? (
            <form onSubmit={onCreate} className="space-y-2 border-b border-line p-3">
              {userClients.length > 1 ? (
                <select
                  className="w-full rounded-md border border-line px-2 py-2 text-sm"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                >
                  {userClients.map((item) => (
                    <option key={item.id} value={item.id}>{item.display_name}</option>
                  ))}
                </select>
              ) : null}
              <input
                className="w-full rounded-md border border-line px-2 py-2 text-sm"
                placeholder="Subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-sm bg-burgundy px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                Start conversation
              </button>
            </form>
          ) : null}
          <ul className="flex-1 overflow-y-auto">
            {threads.length === 0 ? (
              <li className="p-4 text-sm text-muted">No conversations yet.</li>
            ) : (
              threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => openThread(thread.id)}
                    className={
                      thread.id === activeId
                        ? "w-full border-l-2 border-burgundy bg-parchment px-4 py-3 text-left"
                        : "w-full border-l-2 border-transparent px-4 py-3 text-left hover:bg-parchment/60"
                    }
                  >
                    <p className="truncate text-sm font-semibold text-midnight">{thread.subject}</p>
                    <p className="text-xs text-muted">
                      {clientNames[thread.client] ?? "Client"} · {formatDateTime(thread.updated_at)}
                    </p>
                  </button>
                </li>
              ))
            )}
          </ul>
        </Panel>

        <Panel className="flex min-h-[50vh] flex-col">
          {!active ? (
            <div className="grid flex-1 place-items-center p-6">
              <EmptyState
                title="Select a conversation"
                description="Choose a thread on the left, or start a new one. Email notices tell you a message arrived, never what it says."
              />
            </div>
          ) : (
            <>
              <PanelHeader
                title={active.subject}
                description={clientNames[active.client] ?? "Client"}
              />
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {messages.length === 0 ? (
                  <p className="text-sm text-muted">No messages yet. Write the first one.</p>
                ) : (
                  messages.map((message) => (
                    <article key={message.id} className="rounded-lg border border-line p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold text-burgundy">
                          {message.sender_email ?? "Practice"}
                        </p>
                        <p className="text-xs text-muted">{formatDateTime(message.created_at)}</p>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-midnight">
                        {message.body}
                      </p>
                      {message.attachments.length ? (
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {message.attachments.map((file) => (
                            <li key={file.id}>
                              <Badge>{file.filename}</Badge>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </article>
                  ))
                )}
                <div ref={endRef} />
              </div>

              <form onSubmit={onSend} className="border-t border-line p-4">
                {attachments.length ? (
                  <details className="mb-2">
                    <summary className="cursor-pointer text-xs font-semibold text-burgundy">
                      Attach a document ({selectedDocs.length} selected)
                    </summary>
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-sm">
                      {attachments.map((doc) => (
                        <li key={doc.id}>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedDocs.includes(doc.id)}
                              onChange={(event) =>
                                setSelectedDocs((current) =>
                                  event.target.checked
                                    ? [...current, doc.id]
                                    : current.filter((id) => id !== doc.id),
                                )
                              }
                            />
                            <span className="truncate">{doc.filename}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
                <textarea
                  className="min-h-24 w-full rounded-md border border-line p-3 text-sm"
                  placeholder="Write a message…"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !body.trim()}
                    className="inline-flex min-h-11 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {busy ? "Sending…" : "Send"}
                  </button>
                </div>
              </form>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
