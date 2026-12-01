import { afterEach, expect, it, vi } from "vitest";
import { proxyJson } from "@/lib/proxy";

function submitToProxy() {
  return proxyJson(new Request("http://localhost/api/contact", { method: "POST", body: "{}" }), "/api/contact/");
}

afterEach(() => vi.unstubAllGlobals());

it("returns a service-unavailable response when Django cannot be reached", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
  expect((await submitToProxy()).status).toBe(503);
});

it("returns a gateway timeout if the upstream request exceeds the deadline", async () => {
  const controller = new AbortController();
  vi.stubGlobal("AbortSignal", { timeout: () => controller.signal });
  vi.stubGlobal("fetch", vi.fn(async (_url, { signal }) => {
    controller.abort(new DOMException("Timed out", "TimeoutError"));
    signal.throwIfAborted();
  }));
  expect((await submitToProxy()).status).toBe(504);
});

it("replaces private upstream errors while preserving validation responses", async () => {
  const validation = { status: "error", errors: { email: ["Enter a valid email address."] } };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ detail: "Internal mail error" }, { status: 500 }))
    .mockResolvedValueOnce(Response.json(validation, { status: 400 })));
  const unavailable = await submitToProxy();
  expect(unavailable.status).toBe(500);
  expect(await unavailable.json()).toEqual({
    status: "error",
    detail: "The enquiry service is temporarily unavailable.",
  });
  const invalid = await submitToProxy();
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toEqual(validation);
});
