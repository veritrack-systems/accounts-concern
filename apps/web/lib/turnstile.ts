/** Cloudflare's published always-pass test site key. Not a secret. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

/**
 * The Turnstile site key. The published test key is the fallback so a local
 * or CI build still renders the widget; production enforces the real secret on
 * the server side (`assert_production_settings` rejects the test secret), and
 * a missing site key is called out by the deployment checks.
 */
export function turnstileSiteKey(): string {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return configured && configured.length > 0 ? configured : TURNSTILE_TEST_SITE_KEY;
}
