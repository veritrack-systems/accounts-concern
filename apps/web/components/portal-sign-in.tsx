"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  PortalError,
  getCsrf,
  login,
  loginWithPasskey,
  resendVerification,
  safeNextPath,
  verifyRecoveryCode,
  verifyTotp,
} from "@/lib/portal-api";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

type Stage = "credentials" | "mfa" | "recovery" | "enrol" | "unverified";

export function PortalSignIn() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("credentials");
  const [methods, setMethods] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function fail(error: unknown) {
    if (error instanceof PortalError) {
      setErrors(error.fields);
      setSummary(error.detail);
    } else {
      setSummary("Something went wrong. Please try again.");
    }
  }

  function destination(): string {
    if (typeof window === "undefined") return "/portal";
    return safeNextPath(window.location.search);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSummary(null);
    setErrors({});
    try {
      await getCsrf();
      if (stage === "credentials") {
        const result = await login(email, password);
        if (result.status === "enrolment_required") {
          // Password accepted but no second factor exists yet. The session can
          // reach only the enrolment endpoints, so send the user there.
          router.push("/portal/enrol");
        } else if (result.status === "email_unverified") {
          setStage("unverified");
        } else if (result.status === "mfa_required") {
          setMethods(result.methods ?? []);
          setStage("mfa");
        } else {
          router.push(destination());
        }
      } else if (stage === "mfa") {
        const result = await verifyTotp(code);
        if (result.status === "ok") router.push(destination());
      } else if (stage === "recovery") {
        const result = await verifyRecoveryCode(code);
        if (result.status === "ok") router.push(destination());
      }
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function onResend() {
    setBusy(true);
    setSummary(null);
    try {
      await resendVerification();
      setSummary("If the address needs confirming, a new link is on its way. Check your inbox.");
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function onPasskey() {
    setBusy(true);
    setSummary(null);
    try {
      const result = await loginWithPasskey(email || undefined);
      if (result.status === "ok") {
        router.push(destination());
      } else if (result.status === "enrolment_required") {
        router.push("/portal/enrol");
      } else if (result.status === "email_unverified") {
        setStage("unverified");
      } else if (result.status === "mfa_required") {
        setMethods(result.methods ?? []);
        setStage("mfa");
      }
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-2xl border border-midnight/10 bg-white p-6">
      {summary ? (
        <div role="alert" className="rounded-md border border-clay/40 bg-[#fdf6f3] px-4 py-3 text-sm font-medium text-clay">
          {summary}
        </div>
      ) : null}

      {stage === "credentials" ? (
        <>
          <TextField
            label="Work email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            error={errors.email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            error={errors.password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={onPasskey} className="w-full">
            Use a passkey
          </Button>
          <p className="text-sm text-muted">
            Accounts are created by the practice. There is no public sign-up.{" "}
            <a href="/portal/forgot-password" className="text-burgundy underline underline-offset-4">
              Forgot your password?
            </a>
          </p>
        </>
      ) : null}

      {stage === "mfa" ? (
        <>
          <p className="text-sm leading-relaxed text-muted">
            {methods.includes("totp")
              ? "Enter the six-digit code from your authenticator app."
              : "Confirm it is you with your passkey, or use a recovery code."}
          </p>
          {methods.includes("totp") ? (
            <TextField
              label="Authentication code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              error={errors.code}
              onChange={(event) => setCode(event.target.value)}
            />
          ) : null}
          {methods.includes("totp") ? (
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Verifying…" : "Verify"}
            </Button>
          ) : null}
          {methods.includes("passkey") ? (
            <Button type="button" variant="outline" disabled={busy} onClick={onPasskey} className="w-full">
              Use a passkey
            </Button>
          ) : null}
          <button
            type="button"
            className="text-sm text-burgundy underline underline-offset-4"
            onClick={() => {
              setStage("recovery");
              setCode("");
            }}
          >
            Use a recovery code
          </button>
        </>
      ) : null}

      {stage === "unverified" ? (
        <>
          <p className="text-sm leading-relaxed text-muted">
            This account is not open yet. Confirm the email address on it, then sign in again.
            A link was sent when the account was created; if it has expired, request a new one.
          </p>
          <Button type="button" disabled={busy} onClick={onResend} className="w-full">
            {busy ? "Sending…" : "Resend the confirmation link"}
          </Button>
          <button
            type="button"
            className="text-sm text-burgundy underline underline-offset-4"
            onClick={() => {
              setStage("credentials");
              setCode("");
            }}
          >
            Back to sign in
          </button>
        </>
      ) : null}

      {stage === "recovery" ? (
        <>
          <p className="text-sm leading-relaxed text-muted">Enter one of your one-time recovery codes.</p>
          <TextField
            label="Recovery code"
            name="recovery"
            value={code}
            error={errors.code}
            onChange={(event) => setCode(event.target.value)}
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Verifying…" : "Verify recovery code"}
          </Button>
        </>
      ) : null}
    </form>
  );
}
