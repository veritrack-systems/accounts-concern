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

  useEffect(() => {
    if (!ready || !window.turnstile) return;
    const container = document.getElementById("turnstile-widget");
    if (!container) return;
    container.replaceChildren();
    const widgetId = window.turnstile.render("#turnstile-widget", {
      sitekey: turnstileSiteKey(),
      callback: (token: string) => onToken(token),
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
    return () => {
      window.turnstile?.remove(widgetId);
    };
  }, [onToken, ready, resetKey]);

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
