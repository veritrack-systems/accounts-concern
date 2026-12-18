"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Portal error boundary. A failed session lookup (API timeout or outage) lands
 * here instead of redirecting to /portal/login, so a slow backend shows a
 * retry screen and never looks like a sign-out. The session cookie is intact.
 *
 * Next redacts server-component error messages in production, so this screen
 * stays generic and always offers a retry.
 */
export default function PortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Portal render failed", error);
  }, [error]);

  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <p className="eyebrow">Client portal</p>
      <h1 className="mt-3 font-serif text-3xl text-burgundy-deep">
        The portal is taking too long to respond
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        We could not reach the portal server just now. You are still signed in — try again in a
        moment.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" onClick={() => reset()}>
          Try again
        </Button>
        <Button href="/portal/login" variant="outline">
          Back to sign in
        </Button>
      </div>
    </main>
  );
}
