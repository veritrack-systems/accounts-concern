import { NextResponse } from "next/server";

/**
 * Server-side logout. Flushes the Django session through the BFF, then clears
 * the session cookie and returns to the sign-in page.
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
    // Even if the upstream call fails, clear the browser cookie below.
  }
  const response = NextResponse.redirect(new URL("/portal/login", request.url), { status: 303 });
  response.cookies.set("portal_sessionid", "", { path: "/", maxAge: 0 });
  response.cookies.set("portal_csrftoken", "", { path: "/", maxAge: 0 });
  return response;
}
