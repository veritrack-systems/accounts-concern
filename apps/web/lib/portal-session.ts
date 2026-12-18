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
 * The API could not be reached or returned an unexpected failure. This is NOT
 * "not signed in": redirecting to /portal/login on a timeout makes a slow API
 * look like a logout, so pages surface this as a retryable error instead.
 */
export class SessionUnavailableError extends Error {
  constructor() {
    super("The portal API could not be reached.");
    this.name = "SessionUnavailableError";
  }
}

/**
 * Server-side session lookup for portal pages. Never trusts a client value.
 *
 * Only ``status: "ok"`` yields a user in `currentUser()`. Callers that need to
 * distinguish `email_unverified` (settings resend link) or `enrolment_required`
 * (enrolment page) should use `sessionState()`.
 *
 * Throws `SessionUnavailableError` when the API times out or fails, instead of
 * reporting `anonymous` — see the class comment.
 */
export async function sessionState(): Promise<SessionState> {
  const base = process.env.API_URL?.trim().replace(/\/$/, "") || "http://127.0.0.1:8000";
  const cookie = (await cookies()).toString();
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  let response: Response;
  try {
    response = await fetch(`${base}/api/auth/session/`, {
      headers: {
        accept: "application/json",
        cookie,
        ...(secret ? { "x-bff-secret": secret } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new SessionUnavailableError();
  }
  // 401 is the API saying "no session"; anything else non-2xx (5xx, a 403 from
  // a misconfigured BFF secret, a gateway error) is an outage, not a sign-out.
  if (response.status === 401 || response.status === 403) return { status: "anonymous" };
  if (!response.ok) throw new SessionUnavailableError();
  try {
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
    throw new SessionUnavailableError();
  }
}

export async function currentUser(): Promise<SessionUser | null> {
  const state = await sessionState();
  return state.status === "ok" ? state.user : null;
}
