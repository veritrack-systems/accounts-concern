"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { turnstileSiteKey } from "@/lib/turnstile";

type TurnstileWidgetProps = {
  nonce: string;
  onToken: (token: string) => void;
  resetKey: number;
};

export function TurnstileWidget({ nonce, onToken, resetKey }: TurnstileWidgetProps) {
  const [ready, setReady] = useState(false);
  const siteKey = turnstileSiteKey();

  useEffect(() => {
    if (!siteKey || !ready || !window.turnstile) return;
    const container = document.getElementById("turnstile-widget");
    if (!container) return;
    container.replaceChildren();
    const widgetId = window.turnstile.render("#turnstile-widget", {
      sitekey: siteKey,
      callback: (token: string) => onToken(token),
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
    return () => {
      window.turnstile?.remove(widgetId);
    };
  }, [onToken, ready, resetKey, siteKey]);

  if (!siteKey) {
    return (
      <div>
        <p id="turnstile-label" className="text-sm font-semibold text-midnight">
          Security check
        </p>
        <p role="alert" className="mt-2 text-sm text-clay">
          Security check unavailable. Please try again later or contact the practice.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p id="turnstile-label" className="text-sm font-semibold text-midnight">
        Security check
      </p>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        nonce={nonce}
        strategy="afterInteractive"
        onReady={() => setReady(true)}
      />
      <div id="turnstile-widget" className="mt-2 min-h-16" aria-labelledby="turnstile-label" />
    </div>
  );
}
