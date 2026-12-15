import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <h1 className="font-serif text-3xl text-burgundy-deep">Reset your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Enter your email and we will send a single-use link. For security, we do not say whether an address exists.
      </p>
      <ForgotPasswordForm />
    </main>
  );
}
