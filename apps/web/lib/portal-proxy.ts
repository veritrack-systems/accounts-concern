/**
 * Same-origin BFF proxy for the authenticated portal.
 *
 * The browser only talks to Next.js. This module forwards allow-listed portal
 * API paths to Django, carrying the session and CSRF cookies, and returns a
 * response with safe headers. It never exposes the Django origin or the BFF
 * secret, and it does not pass upstream response headers through blindly.
 *
 * CSRF: Django's CSRF cookie is HttpOnly, so the browser cannot read it. The
 * BFF reads the `portal_csrftoken` cookie from the incoming request and sets
 * Django's expected `X-CSRFToken` header on unsafe methods. A client-supplied
 * `x-csrf-token` is accepted as a fallback, but the cookie is authoritative.
 */

/** Upstream paths the portal UI is allowed to call. Any other path is a 404. */
export const ALLOWED_PREFIXES = [
  "auth/",
  "client-dashboard/",
  "clients/",
  "memberships/",
  "assignments/",
  "client-requests/",
  "documents/",
  "document-requests/",
  "threads/",
  "tasks/",
  "appointments/",
  "audit/",
  "dashboard/",
  "users/",
  "me/",
] as const;

/** Response headers we copy from upstream. Everything else is dropped. */
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "cache-control"];

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function apiBaseUrl(): string {
  const configured = process.env.API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "http://127.0.0.1:8000";
}

function normalisePath(path: string): string | null {
  const cleaned = path.replace(/^\/+/, "").split("?")[0];
  if (cleaned.includes("..") || cleaned.includes("//")) return null;
  if (!ALLOWED_PREFIXES.some((prefix) => cleaned.startsWith(prefix))) return null;
  return cleaned;
}

function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function unavailable(status: number): Response {
  return Response.json(
    { status: "error", detail: "The portal is temporarily unavailable." },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export async function proxyPortal(request: Request, path: string): Promise<Response> {
  const cleaned = normalisePath(path);
  if (cleaned === null) {
    return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
  }

  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const headers: Record<string, string> = {
    accept: "application/json",
    "x-forwarded-for": forwardedFor(request),
  };

  const cookie = request.headers.get("cookie");
  if (cookie) headers.cookie = cookie;

  if (UNSAFE_METHODS.has(method)) {
    // Django validates X-CSRFToken against the secret in the CSRF cookie, and
    // it rotates that token on login. The HttpOnly `portal_csrftoken` cookie is
    // therefore authoritative; the JS-readable `portal_csrf` cookie is only a
    // convenience for direct callers and may be stale after a rotation.
    const csrf =
      cookieValue(cookie, "portal_csrftoken") ??
      cookieValue(cookie, "portal_csrf") ??
      request.headers.get("x-csrf-token") ??
      "";
    if (csrf) headers["x-csrftoken"] = csrf;
    // Preserve the browser's Origin so Django's CSRF origin check passes when
    // CSRF_TRUSTED_ORIGINS includes the public site. Django compares against
    // the Origin header; it is not a secret.
    const origin = request.headers.get("origin");
    if (origin) headers.origin = origin;
  }

  const secret = process.env.BFF_SHARED_SECRET?.trim();
  if (secret) headers["x-bff-secret"] = secret;

  let body: BodyInit | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      body = await request.arrayBuffer();
      headers["content-type"] = contentType;
    } else if (contentType.includes("application/json")) {
      body = await request.text();
      headers["content-type"] = "application/json";
    }
  }

  const signal = AbortSignal.timeout(15_000);
  let upstream: Response;
  try {
    upstream = await fetch(`${apiBaseUrl()}/api/${cleaned}${url.search}`, {
      method,
      headers,
      body,
      signal,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return unavailable(signal.aborted ? 504 : 503);
  }

  // 5xx is never relayed verbatim: it can carry an internal traceback.
  if (upstream.status >= 500) {
    return unavailable(upstream.status === 504 ? 504 : 502);
  }

  const responseHeaders = new Headers({ "cache-control": "no-store" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  // Pass Set-Cookie through (session rotation, logout) but never a BFF header.
  const setCookie = upstream.headers.get("set-cookie");
  if (setCookie) responseHeaders.set("set-cookie", setCookie);
  if (!responseHeaders.has("content-type")) {
    responseHeaders.set("content-type", "application/json");
  }

  const payload = await upstream.arrayBuffer();
  return new Response(payload, { status: upstream.status, headers: responseHeaders });
}

function forwardedFor(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "0.0.0.0";
}
