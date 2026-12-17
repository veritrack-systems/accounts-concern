"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PortalError, enrolTotpConfirm, enrolTotpStart } from "@/lib/portal-api";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

/**
 * Enrolment for a password-only session. Shows the shared secret and the
 * otpauth link rather than a rendered QR, so no QR dependency is added; the
 * serverside confirms a code before anything is marked active.
 */
export function PortalEnrol() {
  const router = useRouter();
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauth, setOtpauth] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start(event: React.FormEvent) {
    event.preventDefault();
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

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await enrolTotpConfirm(code);
      setCodes(data.recovery_codes);
      setSecret(null);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "That code was not accepted.");
    } finally {
      setBusy(false);
    }
  }

  const safeOtpauth = otpauth && otpauth.startsWith("otpauth://") ? otpauth : null;

  if (codes) {
    return (
      <div className="mt-6 space-y-5 rounded-2xl border border-midnight/10 bg-white p-6">
        <h2 className="font-serif text-xl text-burgundy-deep">Authenticator added</h2>
        <p className="text-sm leading-relaxed text-muted">
          Store these recovery codes somewhere safe. Each works once, and this is the only time
          they are shown.
        </p>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {codes.map((entry) => (
            <li key={entry} className="rounded bg-parchment px-3 py-2 text-center font-mono">
              {entry}
            </li>
          ))}
        </ul>
        <Button type="button" className="w-full" onClick={() => router.push("/portal")}>
          Continue to the portal
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={secret ? confirm : start}
      noValidate
      className="mt-6 space-y-4 rounded-2xl border border-midnight/10 bg-white p-6"
    >
      {error ? (
        <p role="alert" className="text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}

      {secret ? (
        <>
          <p className="text-sm leading-relaxed text-muted">
            Add this key to your authenticator app, then enter the six-digit code it shows.
          </p>
          <code className="block break-all rounded bg-parchment p-3 text-sm">{secret}</code>
          {safeOtpauth ? (
            <a
              href={safeOtpauth}
              className="text-sm font-semibold text-burgundy underline underline-offset-4"
            >
              Open in authenticator
            </a>
          ) : otpauth ? (
            <p className="break-all text-xs text-muted">{otpauth}</p>
          ) : null}
          <TextField
            label="Authentication code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Confirming…" : "Confirm and finish"}
          </Button>
        </>
      ) : (
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Preparing…" : "Set up an authenticator app"}
        </Button>
      )}
    </form>
  );
}
