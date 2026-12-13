import { cookies } from "next/headers";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "partner" | "manager" | "staff" | "client";
  has_mfa: boolean;
  is_email_verified: boolean;
  client_ids: string[];
  clients?: Array<{ id: string; display_name: string }>;
};

/** Server-side session lookup for portal pages. Never trusts a client value. */
export async function currentUser(): Promise<SessionUser | null> {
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
    if (!response.ok) return null;
    const payload = (await response.json()) as { status: string; user?: SessionUser };
    if (payload.status !== "ok" || !payload.user) return null;
    return payload.user;
  } catch {
    return null;
  }
}
