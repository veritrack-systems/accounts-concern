import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalMessages } from "@/components/portal-messages";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Messages", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MessagesPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="Conversation"
        title="Messages"
        description="Notifications say a message has arrived; they never include its contents. Attachments are links to documents in your private store."
      />
      <div className="mt-8">
        <PortalMessages
          userClients={user.clients ?? user.client_ids.map((id) => ({ id, display_name: id }))}
        />
      </div>
    </PortalShell>
  );
}
