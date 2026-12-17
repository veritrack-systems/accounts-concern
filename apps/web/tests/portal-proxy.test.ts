import { afterEach, describe, expect, it, vi } from "vitest";
import { forwardedFor, normalisePath, proxyPortal } from "@/lib/portal-proxy";
import { clientIp } from "@/lib/proxy";
import { GET as portalRouteGet } from "@/app/api/portal/[...path]/route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("portal proxy path normalisation", () => {
  it("rejects encoded and double-encoded traversal", () => {
    expect(normalisePath("auth/%2e%2e/%2e%2e/health/")).toBeNull();
    expect(normalisePath("auth/%252e%252e/x/")).toBeNull();
    expect(normalisePath("auth/..%2fadmin/")).toBeNull();
    expect(normalisePath("auth/x/../../health/")).toBeNull();
    expect(normalisePath("auth/\\..\\health/")).toBeNull();
    expect(normalisePath("auth//login/")).toBeNull();
    expect(normalisePath("auth/./login/")).toBeNull();
    expect(normalisePath("health/")).toBeNull();
  });

  it("accepts normal allow-listed paths", () => {
    expect(normalisePath("auth/login/")).toBe("auth/login/");
    expect(normalisePath("/auth/login")).toBe("auth/login/");
    expect(normalisePath("documents/11111111-2222-3333-4444-555555555555/")).toBe(
      "documents/11111111-2222-3333-4444-555555555555/",
    );
  });

  it("returns 404 for traversal without calling upstream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/auth/%2e%2e/%2e%2e/health", {
      method: "GET",
    });
    const response = await proxyPortal(request, "auth/%2e%2e/%2e%2e/health/");
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("route handler rejects decoded traversal segments", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/auth/%252e%252e/x", { method: "GET" });
    const response = await portalRouteGet(request, {
      params: Promise.resolve({ path: ["auth", "%2e%2e", "x"] }),
    });
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("route handler allows normal paths", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/auth/login", { method: "GET" });
    const response = await portalRouteGet(request, {
      params: Promise.resolve({ path: ["auth", "login"] }),
    });
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/auth\/login\/$/),
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("portal proxy cookies", () => {
  it("preserves multiple Set-Cookie headers", async () => {
    const headers = new Headers({ "content-type": "application/json" });
    headers.append("set-cookie", "portal_sessionid=abc; Path=/; HttpOnly");
    headers.append("set-cookie", "portal_csrf=token; Path=/");
    const upstream = new Response("{}", { status: 200, headers });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(upstream));

    const response = await proxyPortal(
      new Request("https://portal.test/api/portal/auth/login/", { method: "POST" }),
      "auth/login/",
    );
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies).toContain("portal_sessionid=abc; Path=/; HttpOnly");
    expect(cookies).toContain("portal_csrf=token; Path=/");
  });
});

describe("client IP forwarding", () => {
  it("prefers x-real-ip and ignores client-supplied first XFF hop", () => {
    const request = new Request("https://portal.test/api/portal/me/", {
      headers: {
        "x-real-ip": "203.0.113.9",
        "x-forwarded-for": "1.2.3.4, 203.0.113.9",
      },
    });
    expect(forwardedFor(request)).toBe("203.0.113.9");
    expect(clientIp(request)).toBe("203.0.113.9");
  });

  it("uses the last X-Forwarded-For hop when x-real-ip is absent", () => {
    const request = new Request("https://portal.test/api/portal/me/", {
      headers: { "x-forwarded-for": "6.6.6.6, 198.51.100.7" },
    });
    expect(forwardedFor(request)).toBe("198.51.100.7");
    expect(clientIp(request)).toBe("198.51.100.7");
  });

  it("falls back to 0.0.0.0 when no address headers exist", () => {
    const request = new Request("https://portal.test/api/portal/me/");
    expect(forwardedFor(request)).toBe("0.0.0.0");
    expect(clientIp(request)).toBe("0.0.0.0");
  });

  it("proxyPortal does not forward the spoofable first hop", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/me/", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.9" },
    });
    await proxyPortal(request, "me/");
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["x-forwarded-for"]).toBe("203.0.113.9");
  });
});

describe("portal proxy CSRF", () => {
  it("forwards the client x-csrf-token header only, never cookie-derived tokens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/me/", {
      method: "PATCH",
      headers: {
        cookie: "portal_csrftoken=secret-from-cookie; portal_csrf=js-cookie-token",
        origin: "https://portal.test",
        "content-type": "application/json",
      },
      body: "{}",
    });
    await proxyPortal(request, "me/");
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["x-csrftoken"]).toBeUndefined();
    expect(headers.origin).toBe("https://portal.test");
    expect(headers.cookie).toContain("portal_csrftoken=secret-from-cookie");
  });

  it("passes through client x-csrf-token when present", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://portal.test/api/portal/me/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": "client-token",
      },
      body: "{}",
    });
    await proxyPortal(request, "me/");
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["x-csrftoken"]).toBe("client-token");
  });
});
