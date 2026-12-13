"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageSquare,
  ScrollText,
  Shield,
  Users,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/portal-session";
import { logout } from "@/lib/portal-api";

const ROLE_LABEL: Record<string, string> = {
  partner: "Partner",
  manager: "Manager",
  staff: "Staff",
  client: "Client",
};

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
};

const WORKSPACE: NavItem[] = [
  { href: "/portal", label: "Overview", icon: LayoutDashboard },
  { href: "/portal/requests", label: "Requests", icon: ClipboardList },
  { href: "/portal/documents", label: "Documents", icon: FolderOpen },
  { href: "/portal/messages", label: "Messages", icon: MessageSquare },
  { href: "/portal/tasks", label: "Tasks", icon: ListTodo },
  { href: "/portal/appointments", label: "Appointments", icon: CalendarDays },
];

const ADMIN: NavItem[] = [
  { href: "/portal/team", label: "Team & access", icon: Users },
  { href: "/portal/audit", label: "Audit log", icon: ScrollText },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/portal" ? pathname === "/portal" : pathname.startsWith(href);
}

export function PortalShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isStaff = user.role !== "client";

  const admin = ADMIN.filter((item) => item.href !== "/portal/audit" || user.role === "partner");
  const roleLabel = ROLE_LABEL[user.role] ?? user.role;

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  async function onSignOut() {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // Even if the call fails, send the user to the sign-in page.
    }
    router.push("/portal/login");
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/portal" className="flex items-center gap-3 border-b border-line px-5 py-5 pr-12">
        <span className="grid size-9 place-items-center rounded bg-burgundy font-serif text-sm text-white">
          AC
        </span>
        <span>
          <span className="block font-serif text-base leading-tight text-burgundy-deep">Client portal</span>
          <span className="block text-[11px] uppercase tracking-wide text-muted">{roleLabel}</span>
        </span>
      </Link>

      <nav aria-label="Portal" className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Workspace</p>
        <ul className="space-y-1">
          {WORKSPACE.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "flex items-center gap-3 rounded-md bg-burgundy px-3 py-2.5 text-sm font-semibold text-white"
                      : "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted hover:bg-parchment hover:text-burgundy"
                  }
                >
                  <Icon className={active ? "size-4 text-white" : "size-4"} aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {isStaff && admin.length ? (
          <>
            <p className="mt-6 px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Administration
            </p>
            <ul className="space-y-1">
              {admin.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "flex items-center gap-3 rounded-md bg-burgundy px-3 py-2.5 text-sm font-semibold text-white"
                          : "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted hover:bg-parchment hover:text-burgundy"
                      }
                    >
                      <Icon className={active ? "size-4 text-white" : "size-4"} aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </nav>

      <div className="border-t border-line p-3">
        <Link
          href="/portal/settings"
          aria-current={isActive(pathname, "/portal/settings") ? "page" : undefined}
          className={
            isActive(pathname, "/portal/settings")
              ? "flex items-center gap-3 rounded-md bg-parchment px-3 py-2.5 text-sm font-semibold text-burgundy"
              : "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted hover:bg-parchment hover:text-burgundy"
          }
        >
          <Shield className="size-4" aria-hidden="true" />
          Security
        </Link>

        <div className="mt-2 flex items-center gap-3 rounded-md px-3 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-burgundy/10 text-sm font-semibold text-burgundy">
            {(user.name || user.email).slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold leading-tight text-midnight">
              {user.name || user.email}
            </span>
            <span className="block truncate text-xs leading-tight text-muted">{user.email}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="mt-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-burgundy hover:bg-parchment disabled:opacity-60"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-ivory lg:grid lg:grid-cols-[272px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-white lg:block">
        {sidebar}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-white px-4 py-3 lg:hidden">
        <Link href="/portal" className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded bg-burgundy font-serif text-xs text-white">AC</span>
          <span className="font-serif text-base text-burgundy-deep">Client portal</span>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          aria-expanded={drawerOpen}
          className="grid size-10 place-items-center rounded-md text-midnight hover:bg-parchment"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-midnight/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-72 max-w-[85vw] bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 grid size-8 place-items-center rounded-md text-muted hover:bg-parchment"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col">
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8">
          {children}
        </main>
        <footer className="border-t border-line py-6">
          <p className="mx-auto max-w-5xl px-5 text-xs text-muted sm:px-8">
            Signed in as {user.email}. Sessions end after 30 minutes of inactivity.
          </p>
        </footer>
      </div>
    </div>
  );
}
