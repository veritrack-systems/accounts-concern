import { NextResponse } from "next/server";

/**
 * Server-side logout. Flushes the Django session through the BFF (best effort),
 * then clears the portal cookies even when the upstream call fails, so the
 * browser can no longer present the session.
 */
export async function POST(request: Request) {
  const base = process.env.API_URL?.trim().replace(/\/$/, "") || "http://127.0.0.1:8000";
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  const cookie = request.headers.get("cookie") ?? "";
  const csrf = request.headers.get("x-csrf-token") ?? "";
  try {
    await fetch(`${base}/api/auth/logout/`, {
      method: "POST",
      headers: {
        cookie,
        ...(csrf ? { "x-csrf-token": csrf } : {}),
        ...(secret ? { "x-bff-secret": secret } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Even if the upstream call fails, clear the browser cookies below.
  }
  const response = NextResponse.redirect(new URL("/portal/login", request.url), { status: 303 });
  response.cookies.set("portal_sessionid", "", { path: "/", maxAge: 0 });
  response.cookies.set("portal_csrftoken", "", { path: "/", maxAge: 0 });
  response.cookies.set("portal_csrf", "", { path: "/", maxAge: 0 });
  return response;
}

/** A direct GET (e.g. from the sign-out fallback) clears cookies and redirects. */
export async function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/portal/login", request.url), { status: 303 });
  response.cookies.set("portal_sessionid", "", { path: "/", maxAge: 0 });
  response.cookies.set("portal_csrftoken", "", { path: "/", maxAge: 0 });
  response.cookies.set("portal_csrf", "", { path: "/", maxAge: 0 });
  // Try the upstream flush too, without blocking indefinitely.
  const base = process.env.API_URL?.trim().replace(/\/$/, "") || "http://127.0.0.1:8000";
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  const cookie = request.headers.get("cookie") ?? "";
  if (cookie) {
    try {
      await fetch(`${base}/api/auth/logout/`, {
        method: "POST",
        headers: {
          cookie,
          ...(secret ? { "x-bff-secret": secret } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(2_000),
      });
    } catch {
      // Cookies are cleared regardless.
    }
  }
  return response;
}
