import type { Metadata } from "next";
import { AcceptInviteForm } from "@/components/accept-invite-form";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false, follow: false } };

export default async function AcceptInvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <h1 className="font-serif text-3xl text-burgundy-deep">Set your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Choose a password of at least 12 characters. This page works once, and the link expires after 24 hours.
      </p>
      <AcceptInviteForm token={token ?? ""} />
    </main>
  );
}
