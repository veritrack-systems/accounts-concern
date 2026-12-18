import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalRequests } from "@/components/portal-requests";
import { capabilitiesOf, currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Requests", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const caps = capabilitiesOf(user);
  // Computed by the session endpoint: one API call per render instead of two.
  const unread = user.unread_messages ?? 0;
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="To do"
        title="Requests"
        description="Documents and information the practice has asked you for. Provide a file against an item to mark it done."
      />
      <div className="mt-8">
        <PortalRequests uploadClients={caps.upload_clients} />
      </div>
    </PortalShell>
  );
}
