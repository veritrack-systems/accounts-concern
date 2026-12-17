import { afterEach, expect, it, vi } from "vitest";
import { getCalendarTaxRules } from "@/lib/tax-rules";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("loads rates from the server-side API without caching", async () => {
  const rates = [{ code: "vat", name: "Test levy", rate: "4.1250", basis: "Taxable value" }];
  vi.stubEnv("API_URL", "https://api.invalid/");
  const fetch = vi.fn().mockResolvedValue(Response.json(rates));
  vi.stubGlobal("fetch", fetch);

  expect(await getCalendarTaxRules()).toEqual(rates);
  expect(fetch).toHaveBeenCalledWith("https://api.invalid/api/tax-rules/", {
    cache: "no-store",
    signal: expect.any(AbortSignal),
  });
});

it("sends the BFF secret header when configured", async () => {
  const rates = [{ code: "vat", name: "Test levy", rate: "4.1250", basis: "Taxable value" }];
  vi.stubEnv("API_URL", "https://api.invalid/");
  vi.stubEnv("BFF_SHARED_SECRET", "s3cret");
  const fetch = vi.fn().mockResolvedValue(Response.json(rates));
  vi.stubGlobal("fetch", fetch);

  expect(await getCalendarTaxRules()).toEqual(rates);
  expect(fetch).toHaveBeenCalledWith("https://api.invalid/api/tax-rules/", {
    cache: "no-store",
    signal: expect.any(AbortSignal),
    headers: { "x-bff-secret": "s3cret" },
  });
});

it("supplies no rates if Django fails, times out, or sends an invalid response", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response("Unavailable", { status: 503 }))
    .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"))
    .mockResolvedValueOnce(Response.json([{ code: "vat", rate: "unverified" }])));

  expect(await getCalendarTaxRules()).toEqual([]);
  expect(await getCalendarTaxRules()).toEqual([]);
  expect(await getCalendarTaxRules()).toEqual([]);
});
