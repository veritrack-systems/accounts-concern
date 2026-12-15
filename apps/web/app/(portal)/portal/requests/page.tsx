import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalRequests } from "@/components/portal-requests";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Requests", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  return (
    <PortalShell user={user}>
      <PortalPageHeader
        eyebrow="To do"
        title="Requests"
        description="Documents and information the practice has asked you for."
      />
      <div className="mt-8">
        <PortalRequests />
      </div>
    </PortalShell>
  );
}
