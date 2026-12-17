import { afterEach, describe, expect, it, vi } from "vitest";
import { buildContentSecurityPolicy, SECURITY_HEADERS, shouldUpgradeInsecureRequests } from "@/lib/security";
import { TURNSTILE_TEST_SITE_KEY, turnstileSiteKey } from "@/lib/turnstile";

afterEach(() => vi.unstubAllEnvs());

describe("content security policy", () => {
  it("is nonce based and has no unsafe inline scripts in production", () => {
    const policy = buildContentSecurityPolicy({
      nonce: "abc123",
      isDev: false,
      upgradeInsecure: true,
    });
    expect(policy).toContain("'nonce-abc123'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("strict-dynamic");
    expect(policy).toContain("upgrade-insecure-requests");
    expect(policy).not.toContain("unsafe-eval");
    const scriptSrc = policy.split(";").find((directive) => directive.trim().startsWith("script-src"));
    expect(scriptSrc).not.toContain("unsafe-inline");
    expect(policy).toContain("style-src-attr 'unsafe-inline'");
  });

  it("allows the dev refresh runtime only in development", () => {
    const policy = buildContentSecurityPolicy({ nonce: "dev", isDev: true, upgradeInsecure: false });
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("'unsafe-inline'");
    expect(policy).not.toContain("upgrade-insecure-requests");
  });

  it("upgrades insecure requests only on forwarded https, off localhost", () => {
    expect(shouldUpgradeInsecureRequests("web.invalid", "https")).toBe(true);
    expect(shouldUpgradeInsecureRequests("127.0.0.1", "https")).toBe(false);
    expect(shouldUpgradeInsecureRequests("localhost", "https")).toBe(false);
    expect(shouldUpgradeInsecureRequests("web.invalid", "http")).toBe(false);
  });
});

describe("security headers", () => {
  it("sets HSTS preload and the clickjacking and sniffing headers", () => {
    const headers = Object.fromEntries(SECURITY_HEADERS.map((header) => [header.key, header.value]));
    expect(headers["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(headers["Strict-Transport-Security"]).toContain("includeSubDomains");
    expect(headers["Strict-Transport-Security"]).toContain("preload");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
  });
});


describe("turnstile site key", () => {
  it("uses the configured key when present", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "real-key");
    expect(turnstileSiteKey()).toBe("real-key");
  });

  it("falls back to the published test key when unset", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(turnstileSiteKey()).toBe(TURNSTILE_TEST_SITE_KEY);
  });
});
