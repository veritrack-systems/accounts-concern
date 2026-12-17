import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false, follow: false },
};

/**
 * The target of the reset link in `accounts.services.send_password_reset`.
 * The API only accepts the token once, and only inside its 24-hour window.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <h1 className="font-serif text-3xl text-burgundy-deep">Choose a new password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        This page works once, and the link expires after 24 hours. Choosing a new password also
        clears any lock on the account.
      </p>
      <ResetPasswordForm token={token ?? ""} />
    </main>
  );
}
