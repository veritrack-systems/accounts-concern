"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  createTask,
  listClients,
  listTasks,
  updateTask,
  type PortalTask,
} from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, formatDate } from "@/components/portal-ui";

const COLUMNS = [
  { value: "todo", label: "To do" },
  { value: "in-progress", label: "In progress" },
  { value: "blocked", label: "Blocked" },
  { value: "done", label: "Done" },
];

const PRIORITY_TONE = { high: "danger", normal: "info", low: "neutral" } as const;

export function PortalTasks({ isStaff, canCreate }: { isStaff: boolean; canCreate: boolean }) {
  const [tasks, setTasks] = useState<PortalTask[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState("normal");
  const [clientId, setClientId] = useState("");
  const [clientNames, setClientNames] = useState<Record<string, string>>({});
  const [clientVisible, setClientVisible] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await listTasks();
      setTasks(data.tasks);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load tasks.");
    }
  }, []);

  useEffect(() => {
    void load();
    if (isStaff) {
      listClients()
        .then((data) => {
          setClientNames(Object.fromEntries(data.clients.map((item) => [item.id, item.display_name])));
          if (data.clients[0]) setClientId(data.clients[0].id);
        })
        .catch(() => undefined);
    }
  }, [load, isStaff]);

  async function move(task: PortalTask, status: string) {
    setBusy(true);
    setError(null);
    try {
      await updateTask(task.id, { status });
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not update the task.");
    } finally {
      setBusy(false);
    }
  }

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createTask({
        title: title.trim(),
        client: clientId || null,
        due: due || null,
        priority,
        client_visible: clientVisible,
        status: "todo",
        type: "other",
      });
      setTitle("");
      setDue("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not create the task.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}

      {canCreate ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="rounded-sm bg-burgundy px-4 py-2 text-sm font-semibold text-white"
          >
            {showForm ? "Cancel" : "New task"}
          </button>
        </div>
      ) : null}

      {showForm && canCreate ? (
        <Panel className="p-5">
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-midnight sm:col-span-2">
              Title
              <input
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Client
              <select
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                <option value="">Internal</option>
                {Object.entries(clientNames).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-midnight">
              Due date
              <input
                type="date"
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
            </label>
            <label className="text-sm font-semibold text-midnight">
              Priority
              <select
                className="mt-1 w-full rounded-md border border-line px-3 py-2"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="flex items-end gap-2 text-sm text-midnight">
              <input
                type="checkbox"
                checked={clientVisible}
                onChange={(event) => setClientVisible(event.target.checked)}
              />
              Visible to the client
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-burgundy px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                Create task
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((column) => {
          const items = tasks.filter((task) => task.status === column.value);
          return (
            <section key={column.value} aria-label={column.label} className="rounded-xl border border-line bg-parchment/40">
              <div className="flex items-center justify-between px-4 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{column.label}</h2>
                <span className="text-xs text-muted">{items.length}</span>
              </div>
              <ul className="space-y-2 p-3">
                {items.length === 0 ? (
                  <li className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                    Empty
                  </li>
                ) : (
                  items.map((task) => (
                    <li key={task.id} className="rounded-lg border border-line bg-white p-3">
                      <p className="text-sm font-medium text-midnight">{task.title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone={PRIORITY_TONE[task.priority as keyof typeof PRIORITY_TONE] ?? "neutral"}>
                          {task.priority}
                        </Badge>
                        {task.due ? <span className="text-xs text-muted">Due {formatDate(task.due)}</span> : null}
                        {task.client_visible ? <Badge tone="success">Client visible</Badge> : null}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(isStaff
                          ? COLUMNS.filter((target) => target.value !== task.status)
                          : COLUMNS.filter((target) => target.value === "done" && task.status !== "done")
                        ).map((target) => (
                          <button
                            key={target.value}
                            type="button"
                            disabled={busy}
                            onClick={() => move(task, target.value)}
                            className="rounded border border-line px-2 py-1 text-[11px] font-medium text-muted hover:border-burgundy hover:text-burgundy"
                          >
                            → {target.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </section>
          );
        })}
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          description={isStaff ? "Create a task to track work for a client." : "When the practice asks for something, it appears here."}
        />
      ) : null}
    </div>
  );
}
