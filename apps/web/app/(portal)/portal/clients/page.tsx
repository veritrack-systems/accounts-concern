import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalClients } from "@/components/portal-clients";
import { capabilitiesOf, currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Clients", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const caps = capabilitiesOf(user);
  // A client user has no client directory; their own account is the whole view.
  if (!caps.manage_team) redirect("/portal");
  // Computed by the session endpoint: one API call per render instead of two.
  const unread = user.unread_messages ?? 0;

  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="Practice"
        title="Clients"
        description="Every client you can reach, with the entities filed under each. Open one to add or edit its companies."
      />
      <div className="mt-8">
        <PortalClients canCreate={caps.create_clients} />
      </div>
    </PortalShell>
  );
}
