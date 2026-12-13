import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { AuditViewer } from "@/components/audit-viewer";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Audit log", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  if (user.role !== "partner") redirect("/portal");
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="Assurance"
        title="Audit log"
        description="An append-only record of security-sensitive actions. Only partners can read or export it; the database rejects updates and deletes."
      />
      <div className="mt-8">
        <AuditViewer />
      </div>
    </PortalShell>
  );
}
