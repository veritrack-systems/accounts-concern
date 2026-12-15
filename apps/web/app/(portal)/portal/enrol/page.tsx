import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalEnrol } from "@/components/portal-enrol";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = {
  title: "Set up two-factor sign-in",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * First-run enrolment. A staff account that has just accepted an invitation
 * holds a password but no second factor, so the API gives it a session that
 * reaches only the enrolment endpoints. This page is where it spends it.
 *
 * Anyone already enrolled is sent to the overview; anyone with no session at
 * all goes back to sign-in.
 */
export default async function PortalEnrolPage() {
  const user = await currentUser();
  if (user?.has_mfa) redirect("/portal");

  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <header className="mb-8">
        <p className="eyebrow">Client portal</p>
        <h1 className="mt-3 font-serif text-3xl text-burgundy-deep">Set up two-factor sign-in</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Staff accounts need a second factor before the portal opens. Add an authenticator app
          now, or use a passkey instead. You will sign in again afterwards.
        </p>
      </header>
      <PortalEnrol />
    </main>
  );
}
