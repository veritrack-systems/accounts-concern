import { cookies } from "next/headers";

export type PortalThreadSummary = {
  id: string;
  client: string;
  subject: string;
  updated_at: string;
  unread: number;
  last_message: { body: string; sender_email: string | null; created_at: string } | null;
};

const API_BASE = () => process.env.API_URL?.trim().replace(/\/$/, "") || "http://127.0.0.1:8000";

/**
 * A server-side GET against the portal API for data a page needs before it
 * renders, such as the unread count in the navigation. Returns null on any
 * failure so a page degrades to no badge rather than an error screen.
 */
export async function portalGet<T>(path: string): Promise<T | null> {
  const cookie = (await cookies()).toString();
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  try {
    const response = await fetch(`${API_BASE()}/api/${path.replace(/^\/+/, "")}`, {
      headers: {
        accept: "application/json",
        cookie,
        ...(secret ? { "x-bff-secret": secret } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Unread message total for the navigation badge.
 *
 * Pages should prefer `user.unread_messages` from the session payload (one API
 * call per render). This helper is kept for callers that have no session user,
 * and still falls back to the thread list.
 */
export async function unreadMessageCount(): Promise<number> {
  const data = await portalGet<{ threads: PortalThreadSummary[] }>("threads/");
  if (!data) return 0;
  return data.threads.reduce((total, thread) => total + (thread.unread ?? 0), 0);
}
