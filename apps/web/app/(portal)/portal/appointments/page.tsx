import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalAppointments } from "@/components/portal-appointments";
import { currentUser } from "@/lib/portal-session";
import { unreadMessageCount } from "@/lib/portal-server";

export const metadata: Metadata = { title: "Appointments", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AppointmentsPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const isStaff = user.role !== "client";
  const unread = await unreadMessageCount();
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow="Calendar"
        title="Appointments"
        description="All times are in Africa/Accra. Add any appointment to your calendar with a single click."
      />
      <div className="mt-8">
        <PortalAppointments
          isStaff={isStaff}
          userClients={user.clients ?? user.client_ids.map((id) => ({ id, display_name: id }))}
        />
      </div>
    </PortalShell>
  );
}
