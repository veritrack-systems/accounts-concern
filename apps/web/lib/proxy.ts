export function clientIp(request: Request): string {
  // Prefer the edge-set x-real-ip; otherwise trust only the last X-Forwarded-For
  // hop, which the platform appends. Never trust a client-supplied first hop.
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter((hop) => hop.length > 0);
    const last = hops[hops.length - 1];
    if (last) return last;
  }
  return "0.0.0.0";
}

export function apiBaseUrl(): string {
  const configured = process.env.API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "http://127.0.0.1:8000";
}

export async function proxyJson(request: Request, path: string): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ status: "error", detail: "Send a JSON body." }, { status: 400 });
  }

  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
    "x-forwarded-for": clientIp(request),
  };
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  if (secret) headers["x-bff-secret"] = secret;

  const signal = AbortSignal.timeout(8_000);
  try {
    const upstream = await fetch(`${apiBaseUrl()}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal,
      cache: "no-store",
    });
    const contentType = upstream.headers.get("content-type") ?? "";
    if (upstream.status >= 500 || !contentType.includes("application/json")) {
      return unavailable(upstream.status >= 500 ? upstream.status : 502);
    }
    const text = await upstream.text();
    return new Response(text || "{}", {
      status: upstream.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return unavailable(signal.aborted ? 504 : 503);
  }
}

function unavailable(status: number): Response {
  return Response.json({ status: "error", detail: "The enquiry service is temporarily unavailable." }, { status });
}
