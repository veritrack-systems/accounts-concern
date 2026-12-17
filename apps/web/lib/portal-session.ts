import { cookies } from "next/headers";

export type {
  PortalCapabilities,
  SessionUser,
} from "@/lib/portal-capabilities";
export { NO_CAPABILITIES, capabilitiesOf } from "@/lib/portal-capabilities";

import type { SessionUser } from "@/lib/portal-capabilities";

/** Raw session state from the API, including states that are not a usable portal session. */
export type SessionState =
  | { status: "ok"; user: SessionUser }
  | { status: "email_unverified"; user?: SessionUser }
  | { status: "mfa_required" }
  | { status: "enrolment_required" }
  | { status: "anonymous" };

/**
 * Server-side session lookup for portal pages. Never trusts a client value.
 *
 * Only ``status: "ok"`` yields a user in `currentUser()`. Callers that need to
 * distinguish `email_unverified` (settings resend link) or `enrolment_required`
 * (enrolment page) should use `sessionState()`.
 */
export async function sessionState(): Promise<SessionState> {
  const base = process.env.API_URL?.trim().replace(/\/$/, "") || "http://127.0.0.1:8000";
  const cookie = (await cookies()).toString();
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  try {
    const response = await fetch(`${base}/api/auth/session/`, {
      headers: {
        accept: "application/json",
        cookie,
        ...(secret ? { "x-bff-secret": secret } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return { status: "anonymous" };
    const payload = (await response.json()) as {
      status?: string;
      user?: SessionUser;
    };
    switch (payload.status) {
      case "ok":
        return payload.user ? { status: "ok", user: payload.user } : { status: "anonymous" };
      case "email_unverified":
        return { status: "email_unverified", user: payload.user };
      case "mfa_required":
        return { status: "mfa_required" };
      case "enrolment_required":
        return { status: "enrolment_required" };
      default:
        return { status: "anonymous" };
    }
  } catch {
    return { status: "anonymous" };
  }
}

export async function currentUser(): Promise<SessionUser | null> {
  const state = await sessionState();
  return state.status === "ok" ? state.user : null;
}
