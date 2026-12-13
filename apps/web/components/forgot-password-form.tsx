"use client";

import { useState } from "react";
import { PortalError, requestPasswordReset } from "@/lib/portal-api";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof PortalError ? err.detail : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return <p className="mt-6 rounded-md bg-parchment p-4 text-sm text-midnight">
      If that address has an account, a reset link is on its way. It expires in 24 hours.
    </p>;
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4 rounded-2xl border border-midnight/10 bg-white p-6">
      {error ? <p role="alert" className="text-sm font-medium text-clay">{error}</p> : null}
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Sending…" : "Send reset link"}</Button>
    </form>
  );
}
