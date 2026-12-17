"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PortalError, verifyEmail } from "@/lib/portal-api";
import { Button } from "@/components/ui/button";

type State = { kind: "working" } | { kind: "done" } | { kind: "error"; detail: string };

export function VerifyEmailForm({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>(
    token ? { kind: "working" } : { kind: "error", detail: "This page needs the link from your email." },
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    verifyEmail(token)
      .then(() => {
        if (!cancelled) setState({ kind: "done" });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          detail:
            err instanceof PortalError ? err.detail : "That link is invalid or has expired.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="mt-6 space-y-4 rounded-2xl border border-midnight/10 bg-white p-6">
      {state.kind === "working" ? <p className="text-sm text-muted">Confirming…</p> : null}
      {state.kind === "done" ? (
        <>
          <h2 className="font-serif text-xl text-burgundy-deep">Address confirmed</h2>
          <p className="text-sm leading-relaxed text-muted">
            Your account is open. Sign in to reach the client portal.
          </p>
        </>
      ) : null}
      {state.kind === "error" ? (
        <p role="alert" className="text-sm font-medium text-clay">
          {state.detail}
        </p>
      ) : null}
      <Button type="button" className="w-full" onClick={() => router.push("/portal/login")}>
        Continue to sign in
      </Button>
    </div>
  );
}
