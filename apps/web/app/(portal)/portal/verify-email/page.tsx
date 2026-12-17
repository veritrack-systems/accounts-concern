import type { Metadata } from "next";
import { VerifyEmailForm } from "@/components/verify-email-form";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
};

/**
 * The target of the link in `accounts.services.send_verification`. Clients
 * must confirm before the portal opens; this page confirms and sends them on.
 */
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <h1 className="font-serif text-3xl text-burgundy-deep">Confirm your email</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        This confirms the address on your portal account. The link works once.
      </p>
      <VerifyEmailForm token={token ?? ""} />
    </main>
  );
}
