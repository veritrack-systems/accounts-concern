import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalTeam } from "@/components/portal-team";
import { capabilitiesOf, currentUser } from "@/lib/portal-session";
import { unreadMessageCount } from "@/lib/portal-server";

export const metadata: Metadata = { title: "Team", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const caps = capabilitiesOf(user);
  // Not a staff member: this screen is not theirs and they never see the link.
  if (!caps.manage_team) redirect("/portal");
  const unread = await unreadMessageCount();
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="Administration"
        title="Team &amp; access"
        description="Invite users, change roles, and grant client users access to their clients. Invitations are single-use and expire in 24 hours."
      />
      <div className="mt-8">
        <PortalTeam
          currentRole={user.role}
          canInvite
          canManageAssignments={caps.manage_assignments}
          canCreateClients={caps.create_clients}
          canUnlock={caps.unlock_users}
          currentUserId={user.id}
        />
      </div>
    </PortalShell>
  );
}
