"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import {
  PortalError,
  createCompany,
  deleteCompany,
  listClients,
  listCompanies,
  updateCompany,
  type PortalClient,
  type PortalCompany,
} from "@/lib/portal-api";
import { Alert, Badge, EmptyState, Panel, PanelHeader, Skeleton } from "@/components/portal-ui";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";

const EMPTY = {
  legal_name: "",
  reg_no: "",
  tin: "",
  vat_no: "",
  year_end: "",
  industry: "",
  currency: "GHS",
};

export function PortalClientDetail({
  clientId,
  canEdit,
}: {
  clientId: string;
  canEdit: boolean;
}) {
  const [client, setClient] = useState<PortalClient | null>(null);
  const [companies, setCompanies] = useState<PortalCompany[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const [clientData, companyData] = await Promise.all([
        listClients(),
        listCompanies(clientId),
      ]);
      setClient(clientData.clients.find((item) => item.id === clientId) ?? null);
      setCompanies(companyData.companies);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not load the client.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createCompany(clientId, { ...draft, legal_name: draft.legal_name.trim() });
      setDraft(EMPTY);
      setShowForm(false);
      setNotice("Company added.");
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not add the company.");
    } finally {
      setBusy(false);
    }
  }

  async function onSave(company: PortalCompany, field: keyof PortalCompany, value: string) {
    if (value === company[field]) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateCompany(company.id, { [field]: value });
      setNotice("Saved.");
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not save that change.");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(company: PortalCompany) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteCompany(company.id);
      setNotice(`${company.legal_name} removed.`);
      await load();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not remove the company.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl text-burgundy-deep">
              {client?.display_name ?? "Client"}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {client?.type === "individual" ? "Individual" : "Company"} ·{" "}
              {client?.status === "active" ? "Active" : "Inactive"}
            </p>
          </div>
          {canEdit ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowForm((value) => !value)}
            >
              {showForm ? "Cancel" : "Add a company"}
            </Button>
          ) : null}
        </div>
      </Panel>

      {showForm && canEdit ? (
        <Panel className="p-5">
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Legal name"
              name="legal_name"
              value={draft.legal_name}
              onChange={(event) => setDraft({ ...draft, legal_name: event.target.value })}
              required
            />
            <TextField
              label="Registration number"
              name="reg_no"
              value={draft.reg_no}
              onChange={(event) => setDraft({ ...draft, reg_no: event.target.value })}
            />
            <TextField
              label="TIN"
              name="tin"
              value={draft.tin}
              onChange={(event) => setDraft({ ...draft, tin: event.target.value })}
            />
            <TextField
              label="VAT number"
              name="vat_no"
              value={draft.vat_no}
              onChange={(event) => setDraft({ ...draft, vat_no: event.target.value })}
            />
            <TextField
              label="Year end (MM-DD)"
              name="year_end"
              placeholder="12-31"
              value={draft.year_end}
              onChange={(event) => setDraft({ ...draft, year_end: event.target.value })}
            />
            <TextField
              label="Industry"
              name="industry"
              value={draft.industry}
              onChange={(event) => setDraft({ ...draft, industry: event.target.value })}
            />
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy || !draft.legal_name.trim()}>
                {busy ? "Saving…" : "Add company"}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader
          title="Companies"
          description={`${companies.length} ${companies.length === 1 ? "entity" : "entities"}`}
        />
        <ul className="divide-y divide-line">
          {companies.length === 0 ? (
            <li className="p-5">
              <EmptyState
                icon={<Building2 className="size-7" />}
                title="No companies recorded"
                description="Add one so documents and financial reports can be filed against the right entity."
              />
            </li>
          ) : (
            companies.map((company) => (
              <li key={company.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-midnight">{company.legal_name}</p>
                    <p className="mt-1 text-xs text-muted">
                      {company.industry || "No industry"} · Year end {company.year_end || "—"} ·{" "}
                      {company.currency}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {company.reg_no ? <Badge>Reg {company.reg_no}</Badge> : null}
                      {company.tin ? <Badge>TIN {company.tin}</Badge> : null}
                      {company.vat_no ? <Badge>VAT {company.vat_no}</Badge> : null}
                    </div>
                  </div>
                  {canEdit ? (
                    <ConfirmButton
                      onConfirm={() => onDelete(company)}
                      disabled={busy}
                      confirmLabel="Remove company?"
                    >
                      Remove
                    </ConfirmButton>
                  ) : null}
                </div>
                {canEdit ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-muted">
                      Industry
                      <input
                        defaultValue={company.industry}
                        onBlur={(event) => onSave(company, "industry", event.target.value)}
                        className="mt-1 w-full rounded border border-line px-2 py-1 text-sm text-midnight"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted">
                      Year end (MM-DD)
                      <input
                        defaultValue={company.year_end}
                        placeholder="12-31"
                        onBlur={(event) => onSave(company, "year_end", event.target.value)}
                        className="mt-1 w-full rounded border border-line px-2 py-1 text-sm text-midnight"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted">
                      TIN
                      <input
                        defaultValue={company.tin}
                        onBlur={(event) => onSave(company, "tin", event.target.value)}
                        className="mt-1 w-full rounded border border-line px-2 py-1 text-sm text-midnight"
                      />
                    </label>
                  </div>
                ) : null}
              </li>
            ))
          )}
        </ul>
      </Panel>
    </div>
  );
}
