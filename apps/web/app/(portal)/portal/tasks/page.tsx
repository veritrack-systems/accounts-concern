import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { PortalPageHeader } from "@/components/portal-ui";
import { PortalTasks } from "@/components/portal-tasks";
import { capabilitiesOf, currentUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Tasks", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const user = await currentUser();
  if (!user) redirect("/portal/login");
  const caps = capabilitiesOf(user);
  const isStaff = user.role !== "client";
  // Computed by the session endpoint: one API call per render instead of two.
  const unread = user.unread_messages ?? 0;
  return (
    <PortalShell user={user} badges={unread ? { "/portal/messages": unread } : {}}>
      <PortalPageHeader
        eyebrow={isStaff ? "Work" : "Requests"}
        title={isStaff ? "Task board" : "Your tasks"}
        description={
          isStaff
            ? "Track work across your clients. Client-visible tasks appear in the client's portal."
            : "Requests the practice has made that are visible to you."
        }
      />
      <div className="mt-8">
        <PortalTasks isStaff={isStaff} canCreate={caps.create_tasks} />
      </div>
    </PortalShell>
  );
}
