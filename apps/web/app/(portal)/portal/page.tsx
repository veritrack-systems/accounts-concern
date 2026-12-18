import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalOverview } from "@/components/portal-overview";
import { PortalPageHeader } from "@/components/portal-ui";
import { currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Overview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const welcome = (name: string) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", hour: "2-digit", hour12: false }).format(new Date()),
  );
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return `${part}, ${name.split(" ")[0] || name}`;
};

export default async function PortalHome() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const isStaff = user.role !== "client";
  // Computed by the session endpoint: one API call per render instead of two.
  const unread = user.unread_messages ?? 0;

  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow={isStaff ? "Practice workspace" : "Your account"}
        title={welcome(user.name || user.email)}
        description={
          isStaff
            ? "Work across your assigned clients. Everything here is scoped to clients you can access."
            : "Your documents, requests, messages and appointments in one place."
        }
      />
      <div className="mt-8">
        <PortalOverview isStaff={isStaff} />
      </div>
    </PortalShell>
  );
}
