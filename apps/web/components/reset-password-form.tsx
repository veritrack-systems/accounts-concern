"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PortalError, confirmPasswordReset } from "@/lib/portal-api";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset(token, password);
      setDone(true);
    } catch (err) {
      setError(
        err instanceof PortalError
          ? err.fields.password ?? err.detail
          : "That link is invalid or has expired.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mt-6 space-y-4 rounded-2xl border border-midnight/10 bg-white p-6">
        <h2 className="font-serif text-xl text-burgundy-deep">Password changed</h2>
        <p className="text-sm leading-relaxed text-muted">
          Sign in with your email and the new password. Staff accounts are then asked for a second
          factor.
        </p>
        <Button type="button" className="w-full" onClick={() => router.push("/portal/login")}>
          Continue to sign in
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mt-6 space-y-4 rounded-2xl border border-midnight/10 bg-white p-6"
    >
      {error ? (
        <p role="alert" className="text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
      {!token ? (
        <p className="text-sm font-medium text-clay">
          This page needs the link from your email. Request a new one from the sign-in screen.
        </p>
      ) : null}
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters. Avoid common or numeric-only passwords."
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Button type="submit" disabled={busy || !token} className="w-full">
        {busy ? "Saving…" : "Set password"}
      </Button>
    </form>
  );
}
