export type ApiSuccess = { status: "accepted" };

export type ApiFailure = {
  status: "error";
  detail?: string;
  errors?: Record<string, string[]>;
};

const unavailableMessage =
  "We couldn’t confirm that your form was received. Please try again in a few minutes.";

export class ApiError extends Error {
  status: number;
  detail: string;
  unavailable: boolean;
  fields: Record<string, string>;

  constructor(status: number, body: ApiFailure | null) {
    const unavailable = status === 0 || status >= 500;
    const detail = unavailable
      ? unavailableMessage
      : body?.detail || "Something went wrong. Please try again.";
    super(detail);
    this.status = status;
    this.detail = detail;
    this.unavailable = unavailable;
    this.fields = {};
    for (const [key, messages] of Object.entries(unavailable ? {} : body?.errors ?? {})) {
      if (messages[0]) this.fields[key] = messages[0];
    }
  }
}

async function postJson<T>(path: string, payload: T): Promise<ApiSuccess> {
  let response: Response;
  let body: ApiSuccess | ApiFailure | null;
  try {
    const signal = AbortSignal.timeout(12_000);
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    body = await response.json().catch((error: unknown) => {
      if (signal.aborted) throw error;
      return null;
    });
  } catch {
    throw new ApiError(0, null);
  }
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
