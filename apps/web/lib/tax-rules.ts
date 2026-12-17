import { z } from "zod";
import { apiBaseUrl } from "@/lib/proxy";

const calendarRules = z.array(z.object({
  code: z.string(),
  name: z.string(),
  rate: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
  basis: z.string(),
}));

export async function getCalendarTaxRules() {
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  try {
    const response = await fetch(`${apiBaseUrl()}/api/tax-rules/`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
      ...(secret ? { headers: { "x-bff-secret": secret } } : {}),
    });
    if (!response.ok) return [];
    const parsed = calendarRules.safeParse(await response.json());
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}
