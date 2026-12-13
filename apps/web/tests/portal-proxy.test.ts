import { afterEach, describe, expect, it, vi } from "vitest";
import { proxyPortal } from "@/lib/portal-proxy";

const API = "http://127.0.0.1:8000";

function portalRequest(path: string, init?: RequestInit) {
  return proxyPortal(
    new Request(`http://localhost/api/portal/${path}`, {
      method: "GET",
      headers: { cookie: "portal_sessionid=abc; portal_csrftoken=token123" },
      ...init,
    }),
    path,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("portal BFF proxy", () => {
  it("only forwards allow-listed upstream paths", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    await portalRequest("auth/session/");
    const [url] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${API}/api/auth/session/`);
  });

  it("rejects a path traversal attempt without calling upstream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await portalRequest("../../admin/");
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards the session cookie and the CSRF token but never the Django origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    await portalRequest("auth/logout/", {
      method: "POST",
      headers: {
        cookie: "portal_sessionid=abc; portal_csrftoken=token123",
        "x-csrf-token": "token123",
      },
    });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.cookie).toContain("portal_sessionid=abc");
    // The BFF sets Django's expected X-CSRFToken header from the cookie.
    expect(init.headers["x-csrftoken"]).toBe("token123");
    expect(JSON.stringify(init.headers)).not.toContain("127.0.0.1:8000");
  });

  it("reads the CSRF token from the readable portal_csrf cookie on unsafe methods", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    await proxyPortal(
      new Request("http://localhost/api/portal/auth/logout/", {
        method: "POST",
        headers: { cookie: "portal_sessionid=abc; portal_csrf=readable-token", origin: "http://localhost" },
      }),
      "auth/logout/",
    );
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["x-csrftoken"]).toBe("readable-token");
    expect(init.headers.origin).toBe("http://localhost");
  });

  it("adds the BFF shared secret upstream but strips it from the response", async () => {
    vi.stubEnv("BFF_SHARED_SECRET", "server-only-secret");
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        { status: "ok", leak: "should not pass" },
        { headers: { "x-bff-secret": "server-only-secret", "set-cookie": "portal_sessionid=new" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = await portalRequest("auth/session/");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["x-bff-secret"]).toBe("server-only-secret");
    expect(response.headers.get("x-bff-secret")).toBeNull();
    expect(response.headers.get("set-cookie")).toContain("portal_sessionid=new");
  });

  it("returns a sanitised 502 when upstream is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const response = await portalRequest("auth/session/");
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("fetch failed");
    expect(JSON.stringify(body)).not.toContain("127.0.0.1");
  });

  it("refuses an unlisted path", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await portalRequest("schema/");
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
