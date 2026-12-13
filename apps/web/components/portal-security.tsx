"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  enrolTotpConfirm,
  enrolTotpStart,
  listPasskeys,
  registerPasskey,
  removePasskey,
  regenerateRecoveryCodes,
} from "@/lib/portal-api";
import { Alert, Badge, Panel, PanelHeader, formatDateTime } from "@/components/portal-ui";
import { Button } from "@/components/ui/button";

type PasskeyRecord = { id: string; label: string; created_at: string };

export function PortalSecurity({ role, hasMfa }: { role: string; hasMfa: boolean }) {
  const [passkeys, setPasskeys] = useState<PasskeyRecord[]>([]);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauth, setOtpauth] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isStaff = role !== "client";

  const loadPasskeys = useCallback(async () => {
    try {
      const data = await listPasskeys();
      setPasskeys(data.passkeys);
    } catch {
      // Non-fatal.
    }
  }, []);

  useEffect(() => {
    void loadPasskeys();
  }, [loadPasskeys]);

  async function startTotp() {
    setBusy(true);
    setError(null);
    try {
      const data = await enrolTotpStart();
      setSecret(data.secret);
      setOtpauth(data.otpauth_url);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not start enrolment.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmTotp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await enrolTotpConfirm(code);
      setCodes(data.recovery_codes);
      setMessage("Authenticator added. Store these recovery codes somewhere safe — they are shown once.");
      setSecret(null);
      setOtpauth(null);
      setCode("");
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "That code was not accepted.");
    } finally {
      setBusy(false);
    }
  }

  async function addPasskey() {
    setBusy(true);
    setError(null);
    try {
      await registerPasskey("This device");
      setMessage("Passkey added.");
      await loadPasskeys();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "The passkey could not be added.");
    } finally {
      setBusy(false);
    }
  }

  async function dropPasskey(id: string) {
    setBusy(true);
    setError(null);
    try {
      await removePasskey(id);
      await loadPasskeys();
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not remove the passkey.");
    } finally {
      setBusy(false);
    }
  }

  async function regenerate() {
    setBusy(true);
    setError(null);
    try {
      const data = await regenerateRecoveryCodes();
      setCodes(data.recovery_codes);
      setMessage("New recovery codes generated. The old ones no longer work.");
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not regenerate codes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {message ? <Alert tone="success">{message}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      {codes ? (
        <Panel className="p-5">
          <PanelHeader title="Recovery codes" description="Each code works once. Keep them offline." />
          <ul className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {codes.map((entry) => (
              <li key={entry} className="rounded bg-parchment px-3 py-2 text-center font-mono">{entry}</li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader
          title="Authenticator app"
          description="A time-based code from any TOTP app (Google Authenticator, 1Password, Authy)."
          action={hasMfa ? <Badge tone="success">Active</Badge> : <Badge tone="warn">Not set up</Badge>}
        />
        <div className="p-5">
          {secret ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">Add this secret to your app, then confirm a code.</p>
              <code className="block break-all rounded bg-parchment p-3 text-sm">{secret}</code>
              {otpauth ? (
                <a href={otpauth} className="text-sm font-semibold text-burgundy underline underline-offset-4">
                  Open in authenticator
                </a>
              ) : null}
              <form onSubmit={confirmTotp} className="flex items-end gap-3">
                <label className="text-sm font-semibold text-midnight">
                  Code
                  <input
                    inputMode="numeric"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    className="mt-1 block w-36 rounded-md border border-line px-3 py-2"
                  />
                </label>
                <Button type="submit" disabled={busy}>Confirm</Button>
              </form>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button type="button" disabled={busy} onClick={startTotp}>Add authenticator</Button>
              {hasMfa ? (
                <Button type="button" variant="outline" disabled={busy} onClick={regenerate}>
                  Regenerate recovery codes
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Passkeys"
          description="Sign in with your device's fingerprint, face or screen lock. Works with Chrome, Safari and Edge."
        />
        <ul className="divide-y divide-line">
          {passkeys.length === 0 ? (
            <li className="px-5 py-4 text-sm text-muted">No passkeys registered.</li>
          ) : (
            passkeys.map((passkey) => (
              <li key={passkey.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-midnight">{passkey.label}</p>
                  <p className="text-xs text-muted">Added {formatDateTime(passkey.created_at)}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => dropPasskey(passkey.id)}
                  className="rounded border border-clay/30 px-2 py-1 text-xs font-medium text-clay"
                >
                  Remove
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="border-t border-line p-5">
          <Button type="button" variant="outline" disabled={busy} onClick={addPasskey}>
            Add a passkey
          </Button>
          {isStaff ? (
            <p className="mt-2 text-xs text-muted">
              Staff accounts must keep at least one second factor. Removing the last one is blocked.
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel className="p-5">
        <h2 className="font-serif text-lg text-burgundy-deep">Session</h2>
        <p className="mt-1 text-sm text-muted">
          You are signed in with a server-side session. It ends after 30 minutes of inactivity, and signing out
          destroys it on the server. Sessions are never stored in the browser.
        </p>
      </Panel>
    </div>
  );
}
