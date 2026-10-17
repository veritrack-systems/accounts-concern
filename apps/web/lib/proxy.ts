function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "0.0.0.0";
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

  try {
    const upstream = await fetch(`${apiBaseUrl()}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return Response.json(
        {
          status: "error",
          detail: "The enquiry service is unavailable. Please try again, or use the email address on this page.",
        },
        { status: 502 },
      );
    }
    const text = await upstream.text();
    return new Response(text || "{}", {
      status: upstream.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return Response.json(
      {
        status: "error",
        detail: "The enquiry service is unavailable. Please try again, or use the email address on this page.",
      },
      { status: 503 },
    );
  }
}
