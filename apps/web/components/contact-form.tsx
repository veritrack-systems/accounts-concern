"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, submitContact } from "@/lib/api";
import { firm } from "@/config/firm";
import { contactSchema, fieldErrors } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/field";
import { TurnstileWidget } from "@/components/turnstile-widget";

export function ContactForm({ nonce, initialMessage }: { nonce: string; initialMessage?: string }) {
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
      message: String(form.get("message") ?? ""),
      consent: form.get("consent") === "on",
      companyWebsite: String(form.get("companyWebsite") ?? ""),
      turnstileToken: token,
    };
    const parsed = contactSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await submitContact(parsed.data);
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
          Message received
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Thank you. We have your message and will reply to the email address you gave us.
        </p>
      </div>
    );
  }

  const summary = formError?.detail || Object.values(errors)[0];

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-2xl border border-midnight/10 bg-white p-6">
      {summary ? (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-clay/40 bg-[#fdf6f3] px-4 py-3 text-sm font-medium text-clay outline-none"
        >
          {formError?.detail || "Check the highlighted fields and try again."}
          {formError?.unavailable && (
            <>
              {" If your enquiry is urgent, "}
              <a href={`mailto:${firm.email}`} className="underline underline-offset-2">email us</a>.
            </>
          )}
        </div>
      ) : null}
      <TextField label="Name" name="name" autoComplete="name" required error={errors.name} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
      <TextField label="Phone (optional)" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
      <TextAreaField label="How can we help?" name="message" defaultValue={initialMessage} required error={errors.message} />
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="companyWebsite">Company website</label>
        <input id="companyWebsite" name="companyWebsite" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-midnight">
        <input name="consent" type="checkbox" className="mt-1 size-4 accent-midnight" required />
        <span>
          I agree to the practice using these details to reply, as described in the{" "}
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
        {pending ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
