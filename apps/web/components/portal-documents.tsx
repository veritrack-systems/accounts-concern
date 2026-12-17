"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PortalError,
  getDocument,
  listClients,
  listDocuments,
  signedDownloadPath,
  uploadDocument,
  versionDocument,
  type PortalClient,
  type PortalDocument,
  type PortalDocumentDetail,
} from "@/lib/portal-api";
import {
  Alert,
  Badge,
  EmptyState,
  PageToolbar,
  Panel,
  PanelHeader,
  formatBytes,
  formatDateTime,
} from "@/components/portal-ui";

const CATEGORIES = [
  { value: "general", label: "General" },
  { value: "financial-statements", label: "Financial statements" },
  { value: "tax", label: "Tax" },
  { value: "payroll", label: "Payroll" },
  { value: "correspondence", label: "Correspondence" },
  { value: "identity", label: "Identity" },
  { value: "other", label: "Other" },
];

const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  CATEGORIES.map((item) => [item.value, item.label]),
);

export function PortalDocuments({
  userClients,
  uploadClients,
  canVersion = false,
}: {
  userClients: Array<{ id: string; display_name: string }>;
  /** Client ids this person may upload to. Empty means read-only. */
  uploadClients: string[];
  /** Only staff may upload new versions of an existing document. */
  canVersion?: boolean;
}) {
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [clientId, setClientId] = useState(userClients[0]?.id ?? "");
  const [documents, setDocuments] = useState<PortalDocument[]>([]);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadCategory, setUploadCategory] = useState("general");
  const [selected, setSelected] = useState<PortalDocumentDetail | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    listClients()
      .then((data) => {
        setClients(data.clients);
        if (!clientId && data.clients[0]) setClientId(data.clients[0].id);
      })
      .catch(() => {
        // Non-fatal: the page still works with the session-provided clients.
      });
  }, [clientId]);

  const refresh = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const data = await listDocuments(id);
      setDocuments(data.documents);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load documents.");
    }
  }, []);

  useEffect(() => {
    void refresh(clientId);
  }, [clientId, refresh]);

  const canUpload = uploadClients.includes(clientId);

  useEffect(() => {
    if (!selected) return;
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return documents.filter((item) => {
      if (category && item.category !== category) return false;
      if (needle && !item.filename.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [documents, category, search]);

  async function onFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file || !clientId) return;
    if (file.size > 25 * 1024 * 1024) {
      setError("Files must be 25 MB or smaller.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const form = new FormData();
    form.set("client", clientId);
    form.set("file", file);
    form.set("category", uploadCategory);
    try {
      await uploadDocument(form);
      setNotice(`${file.name} uploaded.`);
      await refresh(clientId);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Upload failed.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onView(id: string) {
    setError(null);
    try {
      const data = await getDocument(id);
      setSelected(data.document);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not open the document.");
    }
  }

  async function onDownload(id: string) {
    setError(null);
    try {
      const path = await signedDownloadPath(id);
      window.location.assign(path);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "The download link is not available.");
    }
  }

  async function onNewVersion(id: string, files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("file", file);
    try {
      const data = await versionDocument(id, form);
      setNotice(`New version uploaded (v${data.document.version}).`);
      await refresh(clientId);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  const clientOptions = clients.length ? clients : userClients;
  const activeClient = clientOptions.find((item) => item.id === clientId);

  return (
    <div className="space-y-6">
      <PageToolbar>
        <div className="flex flex-wrap items-center gap-3">
          {clientOptions.length > 1 ? (
            <label className="text-sm font-semibold text-midnight">
              <span className="sr-only">Client</span>
              <select
                className="min-h-11 rounded-md border border-line bg-white px-3 text-sm"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                {clientOptions.map((item) => (
                  <option key={item.id} value={item.id}>{item.display_name}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="text-sm font-semibold text-midnight">
            <span className="sr-only">Category</span>
            <select
              className="min-h-11 rounded-md border border-line bg-white px-3 text-sm"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="min-w-52 flex-1 text-sm font-semibold text-midnight">
            <span className="sr-only">Search documents</span>
            <input
              type="search"
              placeholder="Search by file name"
              className="min-h-11 w-full rounded-md border border-line bg-white px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
      </PageToolbar>

      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {canUpload ? (
        <Panel className="p-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold text-midnight">
              Category for uploads
              <select
                className="mt-1 block min-h-11 rounded-md border border-line bg-white px-3 text-sm"
                value={uploadCategory}
                onChange={(event) => setUploadCategory(event.target.value)}
              >
                {CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy || !clientId}
              className="inline-flex min-h-11 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Uploading…" : "Choose a file"}
            </button>
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              onChange={(event) => onFiles(event.target.files)}
            />
            <p className="text-xs text-muted">PDF, images, Word, Excel or CSV. Up to 25 MB.</p>
          </div>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void onFiles(event.dataTransfer.files);
            }}
            className={
              dragging
                ? "mt-4 rounded-lg border-2 border-dashed border-burgundy bg-parchment px-4 py-8 text-center text-sm font-medium text-burgundy"
                : "mt-4 rounded-lg border-2 border-dashed border-line px-4 py-8 text-center text-sm text-muted"
            }
          >
            Drag a file here to upload it to {activeClient?.display_name ?? "this client"}.
          </div>
        </Panel>
      ) : null}

      <Panel className="flex min-w-0 flex-col overflow-hidden">
        <PanelHeader
          title="Documents"
          description={`${filtered.length} file${filtered.length === 1 ? "" : "s"}`}
        />
        {/* A list, not a table: on a phone the columns would need horizontal
            scroll, and a document list reads better as rows at any width. */}
        {filtered.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No documents here"
              description={
                documents.length === 0
                  ? "Nothing has been shared yet. Upload a file or wait for the practice to share one."
                  : "No documents match your filters."
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {filtered.map((item) => (
              <li key={item.id} className="px-5 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onView(item.id)}
                      className="block max-w-full truncate text-left font-medium text-midnight hover:text-burgundy"
                      title={item.filename}
                    >
                      {item.filename}
                    </button>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <Badge>{CATEGORY_LABEL[item.category] ?? item.category}</Badge>
                      <span>{formatBytes(item.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(item.created_at)}</span>
                      {item.version > 1 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>v{item.version}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onDownload(item.id)}
                      className="text-sm font-semibold text-burgundy hover:underline"
                    >
                      Download
                    </button>
                    {canUpload && canVersion ? (
                      <label className="cursor-pointer text-sm font-medium text-muted hover:text-burgundy">
                        <span className="hidden sm:inline">New version</span>
                        <span className="sm:hidden" aria-hidden="true">+</span>
                        <input
                          type="file"
                          className="sr-only"
                          aria-label={`Upload a new version of ${item.filename}`}
                          onChange={(event) => onNewVersion(item.id, event.target.files)}
                        />
                      </label>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {selected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Document ${selected.filename}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/40 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="break-all font-serif text-xl text-burgundy-deep">{selected.filename}</h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setSelected(null)}
                className="text-sm font-semibold text-muted hover:text-burgundy"
                aria-label="Close"
              >
                Close
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs uppercase tracking-wide text-muted">Category</dt><dd className="mt-1">{CATEGORY_LABEL[selected.category] ?? selected.category}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-muted">Size</dt><dd className="mt-1">{formatBytes(selected.size)}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-muted">Version</dt><dd className="mt-1">v{selected.version}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-muted">Uploaded</dt><dd className="mt-1">{formatDateTime(selected.created_at)}</dd></div>
              <div className="col-span-2"><dt className="text-xs uppercase tracking-wide text-muted">Integrity (SHA-256)</dt><dd className="mt-1 break-all font-mono text-xs text-muted">{selected.sha256}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              {selected.malware_scanned ? "Scanned · " : ""}
              Encrypted at rest · Download link expires in 5 minutes.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => onDownload(selected.id)}
                className="inline-flex min-h-11 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white"
              >
                Download
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
