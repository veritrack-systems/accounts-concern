"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Building2, ChevronRight, Search } from "lucide-react";
import {
  PortalError,
  createClient,
  listClients,
  type PortalClient,
} from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, Skeleton } from "@/components/portal-ui";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function PortalClients({ canCreate }: { canCreate: boolean }) {
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("company");

  const load = useCallback(async () => {
    try {
      const data = await listClients();
      setClients(data.clients);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load clients.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await createClient({ display_name: name.trim(), type });
      setName("");
      setShowForm(false);
      setNotice(`${data.client.display_name} created. Add its company details next.`);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not create the client.");
    } finally {
      setBusy(false);
    }
  }

  const needle = search.trim().toLowerCase();
  const filtered = needle
    ? clients.filter((client) => client.display_name.toLowerCase().includes(needle))
    : clients;

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">Search clients</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clients"
            className="w-full rounded-md border border-line bg-white py-2.5 pl-9 pr-3 text-sm text-midnight outline-none focus-visible:border-burgundy"
          />
        </label>
        {canCreate ? (
          <Button variant="primary" onClick={() => setShowForm((value) => !value)}>
            {showForm ? "Cancel" : "Create a client"}
          </Button>
        ) : null}
      </div>

      {showForm && canCreate ? (
        <Panel className="p-5">
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Display name"
              name="display_name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <label className="text-sm font-semibold text-midnight">
              Type
              <select
                className="mt-2 w-full rounded-md border border-midnight/20 bg-white px-3 py-3 text-base text-midnight"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="company">Company</option>
                <option value="individual">Individual</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy || !name.trim()}>
                {busy ? "Creating…" : "Create client"}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-16" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-7" />}
          title={clients.length ? "No client matches that search" : "No clients yet"}
          description={
            clients.length
              ? "Clear the search to see every client you can reach."
              : canCreate
                ? "Create the first client, then add the companies you file for it."
                : "A partner creates clients. Once one is assigned to you it appears here."
          }
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {filtered.map((client) => (
              <li key={client.id}>
                <Link
                  prefetch={false}
                  href={`/portal/clients/${client.id}`}
                  className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-parchment/50"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-lg bg-burgundy/8 font-serif text-sm text-burgundy"
                  >
                    {client.display_name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-midnight">
                      {client.display_name}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {client.type === "individual" ? "Individual" : "Company"}
                    </span>
                  </span>
                  <Badge tone={client.status === "active" ? "success" : "neutral"}>
                    {client.status}
                  </Badge>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-burgundy"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
