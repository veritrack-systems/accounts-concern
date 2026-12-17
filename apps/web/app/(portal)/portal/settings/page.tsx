import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalSecurity, PortalUnverifiedEmail } from "@/components/portal-security";
import { sessionState } from "@/lib/portal-session";
import { unreadMessageCount } from "@/lib/portal-server";

export const metadata: Metadata = { title: "Security", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const state = await sessionState();
  if (state.status === "email_unverified") {
    return (
      <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
        <PortalPageHeader
          eyebrow="Your account"
          title="Confirm your email"
          description="This address has not been confirmed yet. Some portal features stay closed until it is."
        />
        <div className="mt-8">
          <PortalUnverifiedEmail email={state.user?.email} />
        </div>
      </main>
    );
  }
  if (state.status !== "ok") redirect("/portal/login");
  const user = state.user;
  const unread = await unreadMessageCount();
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="Your account"
        title="Security &amp; sign-in"
        description="Add a passkey or authenticator app. Staff accounts must keep a second factor at all times."
      />
      <div className="mt-8">
        <PortalSecurity
          role={user.role}
          hasMfa={user.has_mfa}
          isEmailVerified={user.is_email_verified}
        />
      </div>
    </PortalShell>
  );
}
