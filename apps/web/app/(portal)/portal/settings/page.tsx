import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalSecurity } from "@/components/portal-security";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Security", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="Your account"
        title="Security &amp; sign-in"
        description="Add a passkey or authenticator app. Staff accounts must keep a second factor at all times."
      />
      <div className="mt-8">
        <PortalSecurity role={user.role} hasMfa={user.has_mfa} />
      </div>
    </PortalShell>
  );
}
