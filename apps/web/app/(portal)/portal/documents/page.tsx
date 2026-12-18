import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalDocuments } from "@/components/portal-documents";
import { capabilitiesOf, currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Documents", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const caps = capabilitiesOf(user);
  // Computed by the session endpoint: one API call per render instead of two.
  const unread = user.unread_messages ?? 0;
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="Files"
        title="Documents"
        description="Encrypted at rest and private to you and the practice. Download links expire within five minutes, and every view and download is audited."
      />
      <div className="mt-8">
        <PortalDocuments
          userClients={user.clients ?? user.client_ids.map((id) => ({ id, display_name: id }))}
          uploadClients={caps.upload_clients}
          canVersion={user.role !== "client"}
        />
      </div>
    </PortalShell>
  );
}
