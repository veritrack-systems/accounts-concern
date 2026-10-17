/** Cloudflare's published always-pass test site key. Not a secret. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

export function turnstileSiteKey(): string {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return configured && configured.length > 0 ? configured : TURNSTILE_TEST_SITE_KEY;
}
