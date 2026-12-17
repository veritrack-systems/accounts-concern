/**
 * Typed client for the portal BFF. Every call goes to the same-origin
 * `/api/portal/*` route. Sessions live in HttpOnly cookies, so nothing here
 * stores a token in localStorage.
 */

export class PortalError extends Error {
  status: number;
  detail: string;
  fields: Record<string, string>;

  constructor(status: number, detail: string, fields: Record<string, string> = {}) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.fields = fields;
  }
}

export type PortalUser = {
  id: string;
  email: string;
  name: string;
  role: "partner" | "manager" | "staff" | "client";
  has_mfa: boolean;
  is_email_verified: boolean;
  client_ids: string[];
  clients?: Array<{ id: string; display_name: string }>;
};

export type SessionResult =
  | { status: "ok"; user: PortalUser }
  | { status: "mfa_required"; methods?: string[] }
  | { status: "enrolment_required" }
  | { status: "email_unverified"; user?: PortalUser };

function csrfFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  // `portal_csrf` is a deliberately JS-readable cookie set by GET /auth/csrf/.
  // The session and primary CSRF cookies stay HttpOnly.
  const match = document.cookie.match(/(?:^|;\s*)portal_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { accept: "application/json" };
  let body: BodyInit | undefined;

  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (method !== "GET") {
    const csrf = csrfFromCookie();
    if (csrf) headers["x-csrf-token"] = csrf;
  }

  // Next.js normalises a trailing slash with a 308; strip it here so a POST is
  // not redirected. The catch-all route re-adds the slash for Django.
  const safePath = path.replace(/^\/+/, "").replace(/\/+$/, "");
  let response: Response;
  try {
    response = await fetch(`/api/portal/${safePath}`, {
      method,
      headers,
      body,
      credentials: "same-origin",
    });
  } catch {
    throw new PortalError(0, "The portal could not be reached. Check your connection.");
  }

  const payload = (await response.json().catch(() => null)) as
    | { detail?: string; errors?: Record<string, string[]>; [key: string]: unknown }
    | null;

  if (!response.ok) {
    const fields: Record<string, string> = {};
    for (const [key, messages] of Object.entries(payload?.errors ?? {})) {
      if (messages[0]) fields[key] = messages[0];
    }
    throw new PortalError(
      response.status,
      payload?.detail || "Something went wrong. Please try again.",
      fields,
    );
  }
  return payload as T;
}

export async function getCsrf(): Promise<void> {
  // The CSRF token is set on the Django side and surfaced by this call; the
  // Set-Cookie is forwarded by the BFF.
  await request("auth/csrf/");
}

export function getSession(): Promise<SessionResult> {
  return request<SessionResult>("auth/session/").catch((error: PortalError) => {
    if (error.status === 401) return { status: "mfa_required" as const };
    throw error;
  });
}

export function login(
  email: string,
  password: string,
): Promise<Extract<SessionResult, { status: "ok" | "mfa_required" | "enrolment_required" | "email_unverified" }>> {
  return request<
    Extract<SessionResult, { status: "ok" | "mfa_required" | "enrolment_required" | "email_unverified" }>
  >("auth/login/", {
    method: "POST",
    body: { email, password },
  });
}

export async function logout(): Promise<void> {
  await request("auth/logout/", { method: "POST" });
}

export function verifyTotp(code: string): Promise<SessionResult> {
  return request("auth/mfa/totp/verify/", { method: "POST", body: { code } });
}

export function verifyRecoveryCode(code: string): Promise<SessionResult> {
  return request("auth/mfa/recovery/verify/", { method: "POST", body: { code } });
}

export function requestPasswordReset(email: string): Promise<unknown> {
  return request("auth/password/reset/", { method: "POST", body: { email } });
}

export function confirmPasswordReset(token: string, password: string): Promise<unknown> {
  return request("auth/password/reset/confirm/", { method: "POST", body: { token, password } });
}

export function changePassword(currentPassword: string, newPassword: string): Promise<unknown> {
  return request("auth/password/change/", {
    method: "POST",
    body: { current_password: currentPassword, new_password: newPassword },
  });
}

/** Send a fresh verification link to the signed-in caller. */
export function resendVerification(): Promise<unknown> {
  return request("auth/verify-email/resend/", { method: "POST" });
}

export function verifyEmail(token: string): Promise<unknown> {
  return request("auth/verify-email/", { method: "POST", body: { token } });
}

export function acceptInvite(token: string, password: string): Promise<unknown> {
  return request("auth/invite/accept/", { method: "POST", body: { token, password } });
}

export function enrolTotpStart(): Promise<{ secret: string; otpauth_url: string }> {
  return request("auth/mfa/totp/enrol/", { method: "POST" });
}

export function enrolTotpConfirm(code: string): Promise<{ recovery_codes: string[] }> {
  return request("auth/mfa/totp/enrol/confirm/", { method: "POST", body: { code } });
}

export type PasskeyOptions = { publicKey: PublicKeyCredentialCreationOptions | PublicKeyCredentialRequestOptions };

function decodeOptions<T extends object>(raw: object): T {
  // py_webauthn returns base64url strings. Convert the fields the browser
  // expects as ArrayBuffer.
  const clone = structuredClone(raw) as Record<string, unknown>;
  if (typeof clone.challenge === "string") clone.challenge = b64urlToBuffer(clone.challenge);
  if (Array.isArray(clone.allowCredentials)) {
    clone.allowCredentials = clone.allowCredentials.map((item) => {
      const descriptor = item as { id: string; [key: string]: unknown };
      return { ...descriptor, id: b64urlToBuffer(descriptor.id) };
    });
  }
  if (Array.isArray(clone.excludeCredentials)) {
    clone.excludeCredentials = clone.excludeCredentials.map((item) => {
      const descriptor = item as { id: string; [key: string]: unknown };
      return { ...descriptor, id: b64urlToBuffer(descriptor.id) };
    });
  }
  if (clone.user && typeof (clone.user as { id?: unknown }).id === "string") {
    (clone.user as { id: ArrayBuffer }).id = b64urlToBuffer((clone.user as { id: string }).id);
  }
  return clone as T;
}

export function b64urlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function bufferToB64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function registerPasskey(label: string): Promise<unknown> {
  const start = await request<{ options: PasskeyOptions["publicKey"] }>(
    "auth/passkey/register/start/",
    { method: "POST" },
  );
  const options = decodeOptions<PublicKeyCredentialCreationOptions>(start.options as object);
  const credential = (await navigator.credentials.create({ publicKey: options })) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAttestationResponse;
  return request("auth/passkey/register/finish/", {
    method: "POST",
    body: {
      label,
      credential: {
        id: credential.id,
        rawId: bufferToB64url(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: bufferToB64url(response.clientDataJSON),
          attestationObject: bufferToB64url(response.attestationObject),
        },
      },
    },
  });
}

export async function loginWithPasskey(email?: string): Promise<SessionResult> {
  const start = await request<{ options: PasskeyOptions["publicKey"] }>(
    "auth/passkey/login/start/",
    { method: "POST", body: email ? { email } : {} },
  );
  const options = decodeOptions<PublicKeyCredentialRequestOptions>(start.options as object);
  const credential = (await navigator.credentials.get({ publicKey: options })) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAssertionResponse;
  return request<SessionResult>("auth/passkey/login/finish/", {
    method: "POST",
    body: {
      credential: {
        id: credential.id,
        rawId: bufferToB64url(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: bufferToB64url(response.clientDataJSON),
          authenticatorData: bufferToB64url(response.authenticatorData),
          signature: bufferToB64url(response.signature),
          userHandle: response.userHandle ? bufferToB64url(response.userHandle) : null,
        },
      },
    },
  });
}

export function listPasskeys(): Promise<{ passkeys: Array<{ id: string; label: string; created_at: string }> }> {
  return request("auth/passkeys/");
}

export function removePasskey(id: string, password: string): Promise<unknown> {
  return request(`auth/passkeys/${id}/remove/`, { method: "POST", body: { password } });
}

export function regenerateRecoveryCodes(password: string): Promise<{ recovery_codes: string[] }> {
  return request("auth/mfa/recovery/regenerate/", { method: "POST", body: { password } });
}

export function disableMfa(password: string): Promise<unknown> {
  return request("auth/mfa/disable/", { method: "POST", body: { password } });
}

// --- portal data ----------------------------------------------------------------

export type PortalClient = {
  id: string;
  display_name: string;
  type: string;
  status: string;
  assigned_manager?: string | null;
  created_at?: string;
};

export function listClients(): Promise<{ clients: PortalClient[] }> {
  return request("clients/");
}

/** Partner only. Creating a client is a tenancy action. */
export function createClient(payload: {
  display_name: string;
  type: string;
  assigned_manager?: string | null;
}): Promise<{ client: PortalClient }> {
  return request("clients/", { method: "POST", body: payload });
}

export function updateClient(
  id: string,
  patch: Partial<Pick<PortalClient, "display_name" | "type" | "status" | "assigned_manager">>,
): Promise<{ client: PortalClient }> {
  return request(`clients/${id}/`, { method: "PATCH", body: patch });
}

export type PortalCompany = {
  id: string;
  client: string;
  legal_name: string;
  reg_no: string;
  tin: string;
  vat_no: string;
  year_end: string;
  industry: string;
  currency: string;
};

export function listCompanies(clientId: string): Promise<{ companies: PortalCompany[] }> {
  return request(`clients/${clientId}/companies/`);
}

export function createCompany(
  clientId: string,
  payload: Partial<Omit<PortalCompany, "id" | "client">> & { legal_name: string },
): Promise<{ company: PortalCompany }> {
  return request(`clients/${clientId}/companies/`, { method: "POST", body: payload });
}

export function updateCompany(
  id: string,
  patch: Partial<Omit<PortalCompany, "id" | "client">>,
): Promise<{ company: PortalCompany }> {
  return request(`companies/${id}/`, { method: "PATCH", body: patch });
}

export function deleteCompany(id: string): Promise<void> {
  return request(`companies/${id}/`, { method: "DELETE" });
}

export type PortalDocument = {
  id: string;
  client: string;
  filename: string;
  category: string;
  size: number;
  version: number;
  created_at: string;
};

export function listDocuments(clientId?: string): Promise<{ documents: PortalDocument[] }> {
  const query = clientId ? `?client=${clientId}` : "";
  return request(`documents/${query}`);
}

export function uploadDocument(form: FormData): Promise<{ document: PortalDocument }> {
  return request("documents/", { method: "POST", form });
}

export type PortalDocumentDetail = PortalDocument & {
  client_name?: string;
  sha256?: string;
  content_type?: string;
  visibility?: string;
  malware_scanned?: boolean;
  download_url?: string;
};

export function getDocument(id: string): Promise<{ document: PortalDocumentDetail }> {
  return request(`documents/${id}/`);
}

export function signedDownloadPath(id: string): Promise<string> {
  return getDocument(id).then((data) => {
    const url = data.document.download_url;
    if (!url) throw new PortalError(404, "No download link is available.");
    return `/api/portal${url.replace(/^\/api/, "")}`;
  });
}

export function versionDocument(id: string, form: FormData): Promise<{ document: PortalDocument }> {
  return request(`documents/${id}/versions/`, { method: "POST", form });
}

// --- messages -------------------------------------------------------------------

export type PortalMessage = {
  id: string;
  thread: string;
  sender: string | null;
  sender_email: string | null;
  body: string;
  created_at: string;
  attachments: Array<{ id: string; filename: string }>;
};

export type PortalThread = {
  id: string;
  client: string;
  subject: string;
  created_at?: string;
  updated_at: string;
  /** Messages in this thread the caller has not read. */
  unread?: number;
  /** One-line preview of the latest message. */
  last_message?: {
    body: string;
    sender_email: string | null;
    created_at: string;
  } | null;
};

export function listThreads(clientId?: string): Promise<{ threads: PortalThread[] }> {
  const query = clientId ? `?client=${clientId}` : "";
  return request(`threads/${query}`);
}

export function getThread(id: string): Promise<{ thread: PortalThread; messages: PortalMessage[] }> {
  return request(`threads/${id}/`);
}

export function sendMessage(
  threadId: string,
  body: string,
  attachments: string[] = [],
): Promise<{ message: PortalMessage }> {
  return request(`threads/${threadId}/messages/`, {
    method: "POST",
    body: { body, attachments },
  });
}

export function createThread(clientId: string, subject: string): Promise<{ thread: PortalThread }> {
  return request("threads/", { method: "POST", body: { client: clientId, subject } });
}

// --- tasks ----------------------------------------------------------------------

export type PortalTask = {
  id: string;
  client: string | null;
  title: string;
  description: string;
  assignee: string | null;
  due: string | null;
  status: string;
  priority: string;
  type: string;
  client_visible: boolean;
};

export function listTasks(status?: string): Promise<{ tasks: PortalTask[] }> {
  const query = status ? `?status=${status}` : "";
  return request(`tasks/${query}`);
}

export function updateTask(id: string, patch: Partial<PortalTask>): Promise<{ task: PortalTask }> {
  return request(`tasks/${id}/`, { method: "PATCH", body: patch });
}

export function createTask(payload: Partial<PortalTask>): Promise<{ task: PortalTask }> {
  return request("tasks/", { method: "POST", body: payload });
}

// --- appointments ---------------------------------------------------------------

export type PortalAppointment = {
  id: string;
  client: string;
  staff: string | null;
  start_utc?: string;
  end_utc?: string;
  start_accra: string;
  end_accra?: string;
  mode: string;
  status: string;
  notes?: string;
};

export function listAppointments(clientId?: string): Promise<{ appointments: PortalAppointment[] }> {
  const query = clientId ? `?client=${clientId}` : "";
  return request(`appointments/${query}`);
}

export function bookAppointment(payload: {
  client: string;
  start: string;
  end: string;
  mode: string;
  notes?: string;
}): Promise<{ appointment: PortalAppointment }> {
  return request("appointments/", { method: "POST", body: payload });
}

export function updateAppointment(
  id: string,
  patch: { status?: string; notes?: string },
): Promise<{ appointment: PortalAppointment }> {
  return request(`appointments/${id}/`, { method: "PATCH", body: patch });
}

export function appointmentIcsPath(id: string): string {
  return `/api/portal/appointments/${id}/ics/`;
}

// --- dashboards -----------------------------------------------------------------

export type ClientDashboard = {
  today: string;
  counts: {
    open_requests: number;
    open_tasks: number;
    documents: number;
    threads: number;
    upcoming_appointments: number;
  };
  requests: Array<{ id: string; client: string; title: string; due_date: string | null; status: string }>;
  tasks: Array<{ id: string; client: string; title: string; due: string | null; status: string; priority: string }>;
  documents: Array<{ id: string; client: string; filename: string; category: string; created_at: string }>;
  threads: Array<{ id: string; client: string; subject: string; updated_at: string }>;
  appointments: Array<{ id: string; client: string; start_accra: string; mode: string; status: string }>;
  unread_messages: number;
};

export function getClientDashboard(): Promise<ClientDashboard> {
  return request("client-dashboard/");
}

export type StaffDashboard = {
  clients: number;
  open_requests: number;
  open_tasks: number;
  documents: number;
  threads: number;
  upcoming_appointments: Array<{ id: string; client: string; start_utc: string; status: string }>;
  role: string;
  today: string;
};

export function getStaffDashboard(): Promise<StaffDashboard> {
  return request("dashboard/");
}

// --- requested-documents checklist ---------------------------------------------

export type DocumentRequest = {
  id: string;
  client: string;
  title: string;
  description?: string;
  due_date: string | null;
  status: string;
  items: Array<{ id: string; label: string; fulfilled: boolean; document?: string | null }>;
};

export function listDocumentRequests(clientId?: string): Promise<{ requests: DocumentRequest[] }> {
  const query = clientId ? `?client=${clientId}` : "";
  return request(`document-requests/${query}`);
}

/** Attach an uploaded document to a checklist item and tick it off. */
export function fulfilRequestItem(
  itemId: string,
  documentId: string,
): Promise<{ status: string; item: { id: string; fulfilled: boolean } }> {
  return request(`document-requests/items/${itemId}/fulfil/`, {
    method: "POST",
    body: { document: documentId },
  });
}

// --- user management ------------------------------------------------------------

export type PortalUserRecord = {
  id: string;
  email: string;
  name: string;
  role: string;
  is_active: boolean;
  is_email_verified: boolean;
  has_mfa: boolean;
  is_locked: boolean;
  last_login: string | null;
};

export function listUsers(role?: string): Promise<{ users: PortalUserRecord[] }> {
  const query = role ? `?role=${role}` : "";
  return request(`users/${query}`);
}

export function inviteUser(payload: {
  email: string;
  name: string;
  role: string;
}): Promise<{ user: PortalUserRecord }> {
  return request("users/invite/", { method: "POST", body: payload });
}

export function updateUser(
  id: string,
  patch: { name?: string; role?: string; is_active?: boolean },
): Promise<{ user: PortalUserRecord }> {
  return request(`users/${id}/`, { method: "PATCH", body: patch });
}

export function unlockUser(id: string): Promise<unknown> {
  return request(`users/${id}/unlock/`, { method: "POST" });
}

export type PortalMembership = {
  id: string;
  user: string;
  client: string;
  email: string;
  name: string;
  client_name: string;
  can_upload: boolean;
  can_message: boolean;
};

export function listMemberships(clientId?: string): Promise<{ memberships: PortalMembership[] }> {
  const query = clientId ? `?client=${clientId}` : "";
  return request(`memberships/${query}`);
}

export function grantMembership(userId: string, clientId: string): Promise<{ membership: PortalMembership }> {
  return request("memberships/", { method: "POST", body: { user: userId, client: clientId } });
}

export function updateMembership(
  id: string,
  patch: { can_upload?: boolean; can_message?: boolean },
): Promise<{ membership: PortalMembership }> {
  return request(`memberships/${id}/`, { method: "PATCH", body: patch });
}

export function revokeMembership(id: string): Promise<void> {
  return request(`memberships/${id}/`, { method: "DELETE" });
}

export type PortalAssignment = {
  id: string;
  user: string;
  client: string;
  email: string;
  name: string;
  client_name: string;
};

export function listAssignments(): Promise<{ assignments: PortalAssignment[] }> {
  return request("assignments/");
}

/** Partner or manager: give a staff member access to one client. */
export function assignStaff(userId: string, clientId: string): Promise<{ assignment: PortalAssignment }> {
  return request("assignments/", { method: "POST", body: { user: userId, client: clientId } });
}

export function unassignStaff(id: string): Promise<void> {
  return request(`assignments/${id}/`, { method: "DELETE" });
}

/** Only allow same-origin portal paths as a post-login destination. */
export function safeNextPath(search: string): string {
  const next = new URLSearchParams(search).get("next");
  if (!next) return "/portal";
  if (!next.startsWith("/portal")) return "/portal";
  if (next.startsWith("//") || next.includes("\\") || next.includes("://")) return "/portal";
  if (!next.startsWith("/portal/") && next !== "/portal") return "/portal";
  if (/[\x00-\x1f\x7f]/.test(next)) return "/portal";
  if (next === "/portal/login" || next.startsWith("/portal/login?")) return "/portal";
  return next;
}
