"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PortalError,
  changePassword,
  disableMfa,
  enrolTotpConfirm,
  enrolTotpStart,
  listPasskeys,
  registerPasskey,
  removePasskey,
  regenerateRecoveryCodes,
  resendVerification,
} from "@/lib/portal-api";
import { Alert, Badge, Panel, PanelHeader, formatDateTime } from "@/components/portal-ui";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";

type PasskeyRecord = { id: string; label: string; created_at: string };

export function PortalSecurity({
  role,
  hasMfa,
  isEmailVerified = true,
}: {
  role: string;
  hasMfa: boolean;
  isEmailVerified?: boolean;
}) {
  const [passkeys, setPasskeys] = useState<PasskeyRecord[]>([]);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauth, setOtpauth] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [sensitiveAction, setSensitiveAction] = useState<
    { kind: "regenerate" } | { kind: "remove-passkey"; id: string } | { kind: "disable" } | null
  >(null);
  const [confirmPassword, setConfirmPassword] = useState("");
  const isStaff = role !== "client";
  const safeOtpauth = otpauth && otpauth.startsWith("otpauth://") ? otpauth : null;

  function beginSensitive(action: { kind: "regenerate" } | { kind: "remove-passkey"; id: string } | { kind: "disable" }) {
    setError(null);
    setMessage(null);
    setConfirmPassword("");
    setSensitiveAction(action);
  }

  async function runSensitive(event: React.FormEvent) {
    event.preventDefault();
    if (!sensitiveAction) return;
    if (!confirmPassword) {
      setError("Enter your password to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (sensitiveAction.kind === "regenerate") {
        const data = await regenerateRecoveryCodes(confirmPassword);
        setCodes(data.recovery_codes);
        setMessage("New recovery codes generated. The old ones no longer work.");
      } else if (sensitiveAction.kind === "remove-passkey") {
        await removePasskey(sensitiveAction.id, confirmPassword);
        setMessage("Passkey removed.");
        await loadPasskeys();
      } else {
        await disableMfa(confirmPassword);
        setMessage("Authenticator removed.");
        await loadPasskeys();
      }
      setSensitiveAction(null);
      setConfirmPassword("");
    } catch (err) {
      setError(
        err instanceof PortalError
          ? err.fields.password ?? err.detail
          : "That action could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }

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


  async function onChangePassword(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    setFieldErrors({});
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Password changed. Other sessions for this account have ended.");
    } catch (err) {
      if (err instanceof PortalError) {
        setFieldErrors(err.fields);
        setError(Object.keys(err.fields).length ? null : err.detail);
      } else {
        setError("The password could not be changed.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onResendVerification() {
    setBusy(true);
    setError(null);
    try {
      await resendVerification();
      setMessage("A new confirmation link is on its way. Check your inbox.");
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {message ? <Alert tone="success">{message}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      {sensitiveAction ? (
        <Panel className="p-5">
          <PanelHeader
            title={
              sensitiveAction.kind === "regenerate"
                ? "Confirm it is you"
                : sensitiveAction.kind === "disable"
                  ? "Disable authenticator"
                  : "Remove passkey"
            }
            description="Enter your password to continue. This protects changes to your second factor."
          />
          <form onSubmit={runSensitive} noValidate className="mt-4 space-y-4">
            <TextField
              label="Password"
              name="confirm-password"
              type="password"
              autoComplete="current-password"
              value={confirmPassword}
              error={fieldErrors.confirm_password}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={busy || !confirmPassword}>
                {busy ? "Working…" : "Confirm"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setSensitiveAction(null);
                  setConfirmPassword("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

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
              {safeOtpauth ? (
                <a href={safeOtpauth} className="text-sm font-semibold text-burgundy underline underline-offset-4">
                  Open in authenticator
                </a>
              ) : otpauth ? (
                <p className="break-all text-xs text-muted">{otpauth}</p>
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
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => beginSensitive({ kind: "regenerate" })}
                >
                  Regenerate recovery codes
                </Button>
              ) : null}
              {hasMfa && !isStaff ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => beginSensitive({ kind: "disable" })}
                >
                  Disable authenticator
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
                  onClick={() => beginSensitive({ kind: "remove-passkey", id: passkey.id })}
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

      {!isEmailVerified ? (
        <Panel>
          <PanelHeader
            title="Email address"
            description="Confirming the address on the account."
            action={<Badge tone="warn">Unconfirmed</Badge>}
          />
          <div className="space-y-3 p-5">
            <p className="text-sm leading-relaxed text-muted">
              This address has not been confirmed. Some portal features stay closed until it is.
              Send yourself a fresh link if the original expired.
            </p>
            <Button type="button" variant="outline" disabled={busy} onClick={onResendVerification}>
              Send a confirmation link
            </Button>
          </div>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader
          title="Password"
          description="Changing it ends every other session for this account."
        />
        <form onSubmit={onChangePassword} noValidate className="space-y-4 p-5">
          <TextField
            label="Current password"
            name="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            error={fieldErrors.current_password}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <TextField
            label="New password"
            name="new-password"
            type="password"
            autoComplete="new-password"
            hint="At least 12 characters. Avoid common or numeric-only passwords."
            value={newPassword}
            error={fieldErrors.new_password}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <Button type="submit" disabled={busy || !currentPassword || !newPassword}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </form>
      </Panel>
    </div>
  );
}

/**
 * Shown on the settings screen when the API reports `email_unverified`: the
 * caller has a real session, but only the resend endpoint is offered.
 */
export function PortalUnverifiedEmail({ email }: { email?: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onResend() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await resendVerification();
      setMessage("A new confirmation link is on its way. Check your inbox.");
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="p-5">
      <PanelHeader
        title="Email address"
        description={email ? `Confirming ${email}.` : "Confirming the address on the account."}
        action={<Badge tone="warn">Unconfirmed</Badge>}
      />
      {message ? <div className="mt-4"><Alert tone="success">{message}</Alert></div> : null}
      {error ? <div className="mt-4"><Alert>{error}</Alert></div> : null}
      <p className="mt-4 text-sm leading-relaxed text-muted">
        Send yourself a fresh confirmation link if the original expired, then sign in again.
      </p>
      <div className="mt-4">
        <Button type="button" variant="outline" disabled={busy} onClick={onResend}>
          {busy ? "Sending…" : "Send a confirmation link"}
        </Button>
      </div>
    </Panel>
  );
}
