"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare, Paperclip, Search, Send } from "lucide-react";
import {
  PortalError,
  createThread,
  getThread,
  listDocuments,
  listThreads,
  sendMessage,
  type PortalDocument,
  type PortalMessage,
  type PortalThread,
} from "@/lib/portal-api";
import { Alert, EmptyState, Skeleton, formatRelative, initials } from "@/components/portal-ui";
import { Button } from "@/components/ui/button";

type ClientOption = { id: string; display_name: string };

/**
 * Two-pane conversations. The list and the thread are separate scroll areas so
 * the composer stays put while the history grows. Sending is optimistic: the
 * message appears immediately and is reconciled with the server response, so a
 * slow connection never looks like a dropped message.
 */
export function PortalMessages({
  userClients,
  currentUserId,
  canMessageClients,
}: {
  userClients: ClientOption[];
  currentUserId: string;
  /** Client ids this person may post to. Empty means read-only everywhere. */
  canMessageClients: string[];
}) {
  const [threads, setThreads] = useState<PortalThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PortalMessage[]>([]);
  const [search, setSearch] = useState("");
  const [body, setBody] = useState("");
  const [attachments, setAttachments] = useState<PortalDocument[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [clientId, setClientId] = useState(
    canMessageClients[0] ?? userClients[0]?.id ?? "",
  );
  const [subject, setSubject] = useState("");
  const [composing, setComposing] = useState(false);
  const clientNames: Record<string, string> = Object.fromEntries(
    userClients.map((item) => [item.id, item.display_name]),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const loadThreads = useCallback(async () => {
    try {
      const data = await listThreads();
      setThreads(data.threads);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load messages.");
    } finally {
      setLoadingThreads(false);
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const openThread = useCallback(async (id: string) => {
    setActiveId(id);
    setLoadingThread(true);
    setSelectedDocs([]);
    setError(null);
    try {
      const data = await getThread(id);
      setMessages(data.messages);
      // Marking read changes the badge, so refresh the list after opening.
      void loadThreads();
      const docs = await listDocuments(data.thread.client);
      setAttachments(docs.documents);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not open the thread.");
    } finally {
      setLoadingThread(false);
    }
  }, [loadThreads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, pending]);

  const active = threads.find((item) => item.id === activeId);
  const canPost = active ? canMessageClients.includes(active.client) : false;

  async function onSend(event?: React.FormEvent) {
    event?.preventDefault();
    if (!body.trim() || !activeId || busy) return;
    const text = body.trim();
    setBusy(true);
    setError(null);
    setPending(text);
    setBody("");
    try {
      const data = await sendMessage(activeId, text, selectedDocs);
      setMessages((current) => [...current, data.message]);
      setSelectedDocs([]);
      void loadThreads();
    } catch (err) {
      // Put the text back so nothing is lost.
      setBody(text);
      setError(err instanceof PortalError ? err.detail : "Your message was not sent.");
    } finally {
      setPending(null);
      setBusy(false);
      composerRef.current?.focus();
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

  const needle = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!needle) return threads;
    return threads.filter(
      (thread) =>
        thread.subject.toLowerCase().includes(needle) ||
        (thread.last_message?.body ?? "").toLowerCase().includes(needle),
    );
  }, [threads, needle]);

  const totalUnread = threads.reduce((total, thread) => total + (thread.unread ?? 0), 0);

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}

      <div className="grid min-h-[calc(100dvh-18rem)] gap-4 lg:grid-cols-[340px_1fr]">
        {/* Conversation list */}
        <section
          aria-label="Conversations"
          className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-white"
        >
          <div className="border-b border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg text-burgundy-deep">
                Conversations
                {totalUnread > 0 ? (
                  <span className="ml-2 rounded-full bg-burgundy px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">
                    {totalUnread}
                  </span>
                ) : null}
              </h2>
              {canMessageClients.length ? (
                <button
                  type="button"
                  onClick={() => setComposing((value) => !value)}
                  className="rounded-sm bg-burgundy px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {composing ? "Cancel" : "New"}
                </button>
              ) : null}
            </div>
            <label className="relative mt-2 block">
              <span className="sr-only">Search conversations</span>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search"
                className="w-full rounded-md border border-line py-2 pl-8 pr-2 text-sm outline-none focus-visible:border-burgundy"
              />
            </label>
          </div>

          {composing ? (
            <form onSubmit={onCreate} className="space-y-2 border-b border-line bg-parchment/40 p-3">
              {userClients.length > 1 ? (
                <select
                  aria-label="Client"
                  className="w-full rounded-md border border-line bg-white px-2 py-2 text-sm"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                >
                  {userClients
                    .filter((item) => canMessageClients.includes(item.id))
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.display_name}
                      </option>
                    ))}
                </select>
              ) : null}
              <input
                className="w-full rounded-md border border-line px-2 py-2 text-sm"
                placeholder="Subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                required
              />
              <button
                type="submit"
                disabled={busy || !subject.trim()}
                className="w-full rounded-sm bg-burgundy px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? "Starting…" : "Start conversation"}
              </button>
            </form>
          ) : null}

          <ul className="min-h-0 flex-1 overflow-y-auto">
            {loadingThreads ? (
              <li className="space-y-2 p-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-14" />
                ))}
              </li>
            ) : filtered.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted">
                {threads.length ? "No conversation matches that search." : "No conversations yet."}
              </li>
            ) : (
              filtered.map((thread) => {
                const selected = thread.id === activeId;
                const unread = thread.unread ?? 0;
                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => openThread(thread.id)}
                      aria-current={selected ? "true" : undefined}
                      className={
                        selected
                          ? "w-full border-l-2 border-burgundy bg-parchment px-4 py-3 text-left"
                          : "w-full border-l-2 border-transparent px-4 py-3 text-left transition-colors hover:bg-parchment/60"
                      }
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={
                            unread
                              ? "truncate text-sm font-bold text-midnight"
                              : "truncate text-sm font-semibold text-midnight"
                          }
                        >
                          {thread.subject}
                        </p>
                        <span className="shrink-0 text-[11px] text-muted">
                          {formatRelative(thread.updated_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {clientNames[thread.client] ?? "Client"}
                      </p>
                      {thread.last_message ? (
                        <p
                          className={
                            unread
                              ? "mt-1 truncate text-xs font-medium text-midnight"
                              : "mt-1 truncate text-xs text-muted"
                          }
                        >
                          {thread.last_message.body}
                        </p>
                      ) : null}
                      {unread > 0 ? (
                        <span className="mt-1 inline-block rounded-full bg-burgundy px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {unread} new
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        {/* Thread */}
        <section
          aria-label="Conversation"
          className="flex min-h-[60vh] flex-col overflow-hidden rounded-xl border border-line bg-white"
        >
          {!active ? (
            <div className="grid flex-1 place-items-center p-6">
              <EmptyState
                icon={<MessageSquare className="size-7" />}
                title="Select a conversation"
                description="Choose a thread, or start a new one. Email notices tell you a message arrived; they never include its contents."
              />
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <h2 className="truncate font-serif text-lg text-burgundy-deep">{active.subject}</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {clientNames[active.client] ?? "Client"} · started{" "}
                    {formatRelative(active.created_at ?? active.updated_at)}
                  </p>
                </div>
                {!canPost ? (
                  <span className="rounded-full bg-parchment px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Read only
                  </span>
                ) : null}
              </header>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-ivory/40 p-5">
                {loadingThread ? (
                  <div className="space-y-3">
                    <Skeleton className="h-20 w-2/3" />
                    <Skeleton className="ml-auto h-20 w-1/2" />
                    <Skeleton className="h-20 w-2/3" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="text-center text-sm text-muted">
                    No messages yet. Write the first one.
                  </p>
                ) : (
                  messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      mine={message.sender === currentUserId}
                    />
                  ))
                )}
                {pending ? (
                  <div className="flex justify-end" aria-live="polite">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-burgundy/60 px-4 py-2.5 text-sm text-white sm:max-w-[70%]">
                      {pending}
                      <span className="ml-2 text-[11px] opacity-80">Sending…</span>
                    </div>
                  </div>
                ) : null}
                <div ref={endRef} />
              </div>

              {canPost ? (
                <form onSubmit={onSend} className="border-t border-line p-4">
                  {attachments.length ? (
                    <details className="mb-2">
                      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-burgundy">
                        <Paperclip className="size-3.5" aria-hidden="true" />
                        Attach a document
                        {selectedDocs.length ? ` (${selectedDocs.length} selected)` : ""}
                      </summary>
                      <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-md border border-line p-2 text-sm">
                        {attachments.map((doc) => (
                          <li key={doc.id}>
                            <label className="flex items-center gap-2 py-0.5">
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
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1">
                      <span className="sr-only">Message</span>
                      <textarea
                        ref={composerRef}
                        className="min-h-[52px] w-full resize-y rounded-md border border-line p-3 text-sm outline-none focus-visible:border-burgundy"
                        placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            void onSend();
                          }
                        }}
                        rows={2}
                      />
                    </label>
                    <Button type="submit" disabled={busy || !body.trim()} className="shrink-0">
                      <Send className="size-4" aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">{busy ? "Sending…" : "Send"}</span>
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="border-t border-line px-4 py-3 text-xs text-muted">
                  Your membership does not allow messaging on this client. Ask the practice to
                  change it.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function MessageBubble({ message, mine }: { message: PortalMessage; mine: boolean }) {
  const author = message.sender_email ?? "Practice";
  return (
    <article className={mine ? "flex justify-end" : "flex justify-start"}>
      <div className={mine ? "max-w-[85%] sm:max-w-[70%]" : "max-w-[85%] sm:max-w-[70%]"}>
        <div
          className={
            mine
              ? "rounded-2xl rounded-br-sm bg-burgundy px-4 py-2.5 text-sm leading-relaxed text-white"
              : "rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-2.5 text-sm leading-relaxed text-midnight"
          }
        >
          <p className="whitespace-pre-wrap break-words">{message.body}</p>
          {message.attachments.length ? (
            <ul className="mt-2 space-y-1">
              {message.attachments.map((file) => (
                <li key={file.id}>
                  <span
                    className={
                      mine
                        ? "inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-[11px] font-medium"
                        : "inline-flex items-center gap-1 rounded bg-parchment px-2 py-0.5 text-[11px] font-medium text-muted"
                    }
                  >
                    <Paperclip className="size-3" aria-hidden="true" />
                    {file.filename}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <p
          className={
            mine
              ? "mt-1 flex items-center justify-end gap-1.5 text-[11px] text-muted"
              : "mt-1 flex items-center gap-1.5 text-[11px] text-muted"
          }
        >
          {!mine ? (
            <span
              aria-hidden="true"
              className="grid size-4 place-items-center rounded-full bg-burgundy/10 text-[8px] font-bold text-burgundy"
            >
              {initials(null, author)}
            </span>
          ) : null}
          <span className="truncate">{mine ? "You" : author}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRelative(message.created_at)}</span>
        </p>
      </div>
    </article>
  );
}
