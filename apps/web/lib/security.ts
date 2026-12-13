export const SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

type CspOptions = {
  nonce: string;
  isDev: boolean;
  upgradeInsecure: boolean;
};

export function buildContentSecurityPolicy({ nonce, isDev, upgradeInsecure }: CspOptions): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (isDev) scriptSrc.push("'unsafe-eval'");

  const styleSrc = ["'self'", `'nonce-${nonce}'`];
  if (isDev) styleSrc.push("'unsafe-inline'");

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    `style-src ${styleSrc.join(" ")}`,
    // Nonces cannot authorise style attributes, and a nonce in style-src
    // silently disables 'unsafe-inline' for them. next/image sets
    // style="color:transparent" and Cloudflare Turnstile sets inline styles,
    // so style attributes are allowed explicitly while style elements stay
    // nonce-gated.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data: https://challenges.cloudflare.com",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src https://challenges.cloudflare.com",
    "connect-src 'self' https://challenges.cloudflare.com",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
  ];

  if (upgradeInsecure) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function shouldUpgradeInsecureRequests(host: string, forwardedProto: string | null): boolean {
  if (forwardedProto !== "https") return false;
  return host !== "localhost" && host !== "127.0.0.1";
}
