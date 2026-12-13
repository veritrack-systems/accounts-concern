import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalTeam } from "@/components/portal-team";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Team", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  if (user.role === "client") redirect("/portal");
  const canManageAssignments = user.role === "partner" || user.role === "manager";
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="Administration"
        title="Team &amp; access"
        description="Invite users, change roles, and grant client users access to their clients. Invitations are single-use and expire in 24 hours."
      />
      <div className="mt-8">
        <PortalTeam canInvite canManageAssignments={canManageAssignments} />
      </div>
    </PortalShell>
  );
}
