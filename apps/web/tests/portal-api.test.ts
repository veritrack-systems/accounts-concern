import { afterEach, describe, expect, it, vi } from "vitest";
import { PortalError, bufferToB64url, b64urlToBuffer } from "@/lib/portal-api";

afterEach(() => vi.unstubAllGlobals());

describe("portal api helpers", () => {
  it("round-trips base64url for passkey buffers", () => {
    const bytes = new Uint8Array([1, 2, 3, 250, 251, 252]);
    const encoded = bufferToB64url(bytes.buffer);
    expect(encoded).not.toMatch(/[+/=]/);
    const decoded = new Uint8Array(b64urlToBuffer(encoded));
    expect(Array.from(decoded)).toEqual([1, 2, 3, 250, 251, 252]);
  });

  it("PortalError carries status, detail and field errors", () => {
    const error = new PortalError(400, "Bad input", { email: "Required" });
    expect(error.status).toBe(400);
    expect(error.detail).toBe("Bad input");
    expect(error.fields.email).toBe("Required");
  });
});

describe("portal request behaviour", () => {
  it("sends the readable CSRF token on unsafe methods", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    // jsdom is not enabled; stub a minimal document for the cookie read.
    vi.stubGlobal("document", { cookie: "portal_csrf=token-abc" });
    const { logout } = await import("@/lib/portal-api");
    await logout();
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers["x-csrf-token"]).toBe("token-abc");
    expect(init.credentials).toBe("same-origin");
    vi.unstubAllGlobals();
  });

  it("strips a trailing slash so Next does not 308 a POST", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("document", { cookie: "" });
    const { logout } = await import("@/lib/portal-api");
    await logout();
    const [url] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("/api/portal/auth/logout");
    vi.unstubAllGlobals();
  });
});
