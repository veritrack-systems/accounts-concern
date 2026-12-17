"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, submitBooking } from "@/lib/api";
import { firm } from "@/config/firm";
import { bookingSchema, fieldErrors } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { TurnstileWidget } from "@/components/turnstile-widget";

const topics = [
  { value: "accounting", label: "Accounting" },
  { value: "bookkeeping", label: "Bookkeeping" },
  { value: "final-accounts", label: "Final accounts" },
  { value: "tax", label: "Tax and VAT" },
  { value: "payroll", label: "Payroll, PAYE and SSNIT" },
  { value: "audit", label: "External audit" },
  { value: "internal-audit", label: "Internal audit outsourcing" },
  { value: "advisory", label: "Advisory" },
  { value: "other", label: "Something else" },
];

export function BookingForm({ nonce, minDate, maxDate, initialTopic = "" }: { nonce: string; minDate: string; maxDate: string; initialTopic?: string }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const onToken = useCallback((value: string) => setToken(value), []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      preferredDate: String(form.get("preferredDate") ?? ""),
      mode: String(form.get("mode") ?? ""),
      topic: String(form.get("topic") ?? ""),
      notes: String(form.get("notes") ?? ""),
      consent: form.get("consent") === "on",
      companyWebsite: String(form.get("companyWebsite") ?? ""),
      turnstileToken: token,
    };
    const parsed = bookingSchema(minDate).safeParse(payload);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await submitBooking(parsed.data);
      setDone(true);
      requestAnimationFrame(() => successRef.current?.focus());
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError(0, null);
      setErrors(apiError.fields);
      setFormError(apiError);
      setToken("");
      setResetKey((value) => value + 1);
      requestAnimationFrame(() => summaryRef.current?.focus());
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-midnight/10 bg-white p-6">
        <h2 ref={successRef} tabIndex={-1} className="font-serif text-3xl text-midnight outline-none">
          Request received
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Thank you. A confirmation email is on its way. This is a request, not a confirmed
          appointment. We will write to you to agree a time.
        </p>
      </div>
    );
  }

  const summary = Object.values(errors)[0] ?? formError?.detail;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-2xl border border-midnight/10 bg-white p-6">
      {summary ? (
        <div
        
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-clay/40 bg-[#fdf6f3] px-4 py-3 text-sm font-medium text-clay outline-none"
        >

          {summary}

          {formError?.unavailable && (
            <>
              {" If your enquiry is urgent, "}
              <a href={`mailto:${firm.consultationsEmail}`} className="underline underline-offset-2">email us</a>.
            </>
          )}
        </div>
      ) : null}
      <TextField label="Name" name="name" autoComplete="name" required error={errors.name} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
      <TextField label="Phone" name="phone" type="tel" autoComplete="tel" required error={errors.phone} />
      <TextField
        label="Preferred date"
        name="preferredDate"
        type="date"
        required
        min={minDate}
        max={maxDate}
        error={errors.preferredDate}
      />
      <SelectField label="How should we meet?" name="mode" required defaultValue="" error={errors.mode}>
        <option value="" disabled>
          Choose one
        </option>
        <option value="in-person">In person, at the office</option>
        <option value="video">Video call</option>
      </SelectField>
      <SelectField label="Topic" name="topic" required defaultValue={initialTopic} error={errors.topic}>
        <option value="" disabled>
          Choose one
        </option>
        {topics.map((topic) => (
          <option key={topic.value} value={topic.value}>
            {topic.label}
          </option>
        ))}
      </SelectField>
      <TextAreaField label="Anything we should know? (optional)" name="notes" error={errors.notes} />
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="booking-website">Company website</label>
        <input id="booking-website" name="companyWebsite" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-midnight">
        <input name="consent" type="checkbox" className="mt-1 size-4 accent-midnight" required />
        <span>
          I agree to the practice using these details to arrange a conversation, as described in the{" "}
          <Link href="/privacy" className="font-semibold text-clay underline underline-offset-2">
            privacy notice
          </Link>
          .
        </span>
      </label>
      {errors.consent ? <p className="text-sm font-medium text-clay">{errors.consent}</p> : null}
      <TurnstileWidget nonce={nonce} onToken={onToken} resetKey={resetKey} />
      {errors.turnstileToken ? <p className="text-sm font-medium text-clay">{errors.turnstileToken}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Request a time"}
      </Button>
    </form>
  );
}
