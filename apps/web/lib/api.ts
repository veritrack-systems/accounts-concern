export type ApiSuccess = { status: "accepted" };

export type ApiFailure = {
  status: "error";
  detail?: string;
  errors?: Record<string, string[]>;
};

export class ApiError extends Error {
  status: number;
  detail: string;
  fields: Record<string, string>;

  constructor(status: number, body: ApiFailure | null) {
    const detail = body?.detail || "Something went wrong. Please try again.";
    super(detail);
    this.status = status;
    this.detail = detail;
    this.fields = {};
    for (const [key, messages] of Object.entries(body?.errors ?? {})) {
      if (messages[0]) this.fields[key] = messages[0];
    }
  }
}

async function postJson<T>(path: string, payload: T): Promise<ApiSuccess> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await response.json().catch(() => null)) as ApiSuccess | ApiFailure | null;
  if (!response.ok || !body || body.status !== "accepted") {
    throw new ApiError(response.status, body && "status" in body && body.status === "error" ? body : null);
  }
  return body;
}

export function submitContact(payload: {
  name: string;
  email: string;
  phone: string;
  message: string;
  consent: true;
  companyWebsite?: string;
  turnstileToken: string;
}): Promise<ApiSuccess> {
  return postJson("/api/contact", payload);
}

export function submitBooking(payload: {
  name: string;
  email: string;
  phone: string;
  preferredDate: string;
  mode: "in-person" | "video";
  topic: string;
  notes: string;
  consent: true;
  companyWebsite?: string;
  turnstileToken: string;
}): Promise<ApiSuccess> {
  return postJson("/api/bookings", payload);
}
