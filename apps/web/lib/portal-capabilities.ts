/**
 * Portal session types and capability helpers.
 *
 * Kept free of `next/headers` so a client component (the shell) can import the
 * types and the capability helpers. The server-only session lookup lives in
 * `portal-session.ts`, which imports from here.
 */

/**
 * What the server says this person may do. Mirrors the API's own permission
 * checks; the UI uses it to avoid offering an action that would fail. The API
 * remains authoritative — this is not a security boundary, it is an honesty one.
 */
export type PortalCapabilities = {
  manage_team: boolean;
  manage_assignments: boolean;
  create_clients: boolean;
  view_audit: boolean;
  unlock_users: boolean;
  create_tasks: boolean;
  create_requests: boolean;
  book_for_client: boolean;
  upload_clients: string[];
  message_clients: string[];
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "partner" | "manager" | "staff" | "client";
  has_mfa: boolean;
  is_email_verified: boolean;
  client_ids: string[];
  clients?: Array<{ id: string; display_name: string }>;
  /** Unread messages across the caller's threads, computed by the session endpoint. */
  unread_messages?: number;
  capabilities?: PortalCapabilities;
};

export const NO_CAPABILITIES: PortalCapabilities = {
  manage_team: false,
  manage_assignments: false,
  create_clients: false,
  view_audit: false,
  unlock_users: false,
  create_tasks: false,
  create_requests: false,
  book_for_client: false,
  upload_clients: [],
  message_clients: [],
};

/** A safe view of the caller's capabilities, for a session built before this field existed. */
export function capabilitiesOf(user: SessionUser): PortalCapabilities {
  return user.capabilities ?? NO_CAPABILITIES;
}
