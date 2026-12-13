import type { Metadata } from "next";
import { PortalSignIn } from "@/components/portal-sign-in";

export const metadata: Metadata = {
  title: "Portal sign-in",
  description: "Sign in to the client portal.",
  robots: { index: false, follow: false },
};

export default function PortalLoginPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-md px-5 py-16">
      <header className="mb-8">
        <p className="eyebrow">Client portal</p>
        <h1 className="mt-3 font-serif text-3xl text-burgundy-deep">Sign in</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Staff sign-in always requires a second factor. Sessions end after 30 minutes of inactivity.
        </p>
      </header>
      <PortalSignIn />
    </main>
  );
}
