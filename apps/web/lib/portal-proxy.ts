/**
 * Same-origin BFF proxy for the authenticated portal.
 *
 * The browser only talks to Next.js. This module forwards allow-listed portal
 * API paths to Django, carrying the session and CSRF cookies, and returns a
 * response with safe headers. It never exposes the Django origin or the BFF
 * secret, and it does not pass upstream response headers through blindly.
 *
 * CSRF: the browser's portal client reads the JS-readable `portal_csrf` cookie
 * and sends `X-CSRFToken` itself. The BFF forwards that header unchanged; it
 * does not synthesise a token from the HttpOnly cookie, because doing so would
 * let a cross-site form submit succeed without the client ever presenting a
 * token (Django's token comparison would compare the cookie to itself).
 */

/** Upstream paths the portal UI is allowed to call. Any other path is a 404. */
export const ALLOWED_PREFIXES = [
  "auth/",
  "client-dashboard/",
  "clients/",
  "companies/",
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

/** Route names, UUIDs and numeric ids only. No percents, slashes or dots-only segments. */
const SEGMENT_PATTERN = /^[a-zA-Z0-9._-]+$/;

export function apiBaseUrl(): string {
  const configured = process.env.API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "http://127.0.0.1:8000";
}

export function normalisePath(path: string): string | null {
  const cleaned = path.replace(/^\/+/, "").split("?")[0];
  if (!cleaned) return null;
  // Any percent-encoding is refused outright. Next decodes the catch-all
  // route parameter once, so a double-encoded `%252e%252e` arrives here as
  // `%2e%2e`; rejecting `%` closes that bypass before URL parsing can collapse
  // the `..` segments during fetch.
  if (cleaned.includes("%")) return null;
  if (cleaned.includes("\\")) return null;
  if (!ALLOWED_PREFIXES.some((prefix) => cleaned.startsWith(prefix))) return null;

  const trimmed = cleaned.replace(/\/+$/, "");
  if (!trimmed) return null;
  const segments = trimmed.split("/");
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") return null;
    if (!SEGMENT_PATTERN.test(segment)) return null;
  }

  // Defence in depth: decode once more and reject traversal characters.
  let decoded: string;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    return null;
  }
  if (
    decoded.includes("..") ||
    decoded.includes("\\") ||
    decoded.startsWith("/") ||
    decoded.includes("//")
  ) {
    return null;
  }

  return `${trimmed}/`;
}

export function forwardedFor(request: Request): string {
  // Prefer the edge-populated client IP; a client cannot set it through
  // Render/Cloudflare. Otherwise take the last X-Forwarded-For hop (the one
  // appended by the trusted proxy), never the client-supplied first entry.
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

  // Build and parse the upstream URL, then re-check the allow-list against the
  // parsed pathname so URL normalisation can never escape the /api/ prefix.
  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(`${apiBaseUrl()}/api/${cleaned}`);
    const base = new URL(apiBaseUrl());
    if (upstreamUrl.origin !== base.origin) {
      return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
    }
    upstreamUrl.search = url.search;
  } catch {
    return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
  }
  if (!upstreamUrl.pathname.startsWith("/api/")) {
    return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
  }
  const relative = upstreamUrl.pathname.slice("/api/".length);
  if (!ALLOWED_PREFIXES.some((prefix) => relative.startsWith(prefix))) {
    return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
  }

  const headers: Record<string, string> = {
    accept: "application/json",
    "x-forwarded-for": forwardedFor(request),
  };

  const cookie = request.headers.get("cookie");
  if (cookie) headers.cookie = cookie;

  if (UNSAFE_METHODS.has(method)) {
    // Forward only the client's X-CSRFToken header. Never derive it from the
    // HttpOnly cookie: that would make Django compare the cookie to itself.
    const csrf = request.headers.get("x-csrf-token");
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

  // Downloads can be large; give GET requests a longer budget.
  const signal = AbortSignal.timeout(method === "GET" ? 60_000 : 15_000);
  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl.toString(), {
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
  // Pass every Set-Cookie header through (session rotation, CSRF rotation,
  // logout). getSetCookie() preserves multiple headers; get("set-cookie")
  // would fold them into one malformed value.
  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : (() => {
          const single = upstream.headers.get("set-cookie");
          return single ? [single] : [];
        })();
  for (const setCookie of setCookies) {
    if (setCookie) responseHeaders.append("set-cookie", setCookie);
  }
  const contentType = upstream.headers.get("content-type") ?? "";
  if (!responseHeaders.has("content-type")) {
    responseHeaders.set("content-type", "application/json");
  }

  // Stream non-JSON successful GET downloads instead of buffering them whole.
  if (
    method === "GET" &&
    upstream.status === 200 &&
    upstream.body &&
    contentType &&
    !contentType.includes("application/json")
  ) {
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  }

  const payload = await upstream.arrayBuffer();
  return new Response(payload, { status: upstream.status, headers: responseHeaders });
}
