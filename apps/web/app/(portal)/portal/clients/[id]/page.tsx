import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalClientDetail } from "@/components/portal-client-detail";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Client", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const { id } = await params;
  // Scope is enforced by the API; a client the caller cannot reach returns 404.
  if (!user.client_ids.includes(id)) notFound();

  const canEdit = user.role !== "client";
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="Client"
        title="Company details"
        description="The entities filed under this client. Documents, tasks and requests hang off the client, not the company."
      />
      <div className="mt-8">
        <PortalClientDetail clientId={id} canEdit={canEdit} />
      </div>
    </PortalShell>
  );
}
