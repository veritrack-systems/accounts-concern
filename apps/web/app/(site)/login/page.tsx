import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Client login",
  description: "Sign in to the secure client portal, or read what it will offer.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

const later = [
  "Upload and download documents for your own company",
  "Read messages from the practice, without sensitive detail in the email notification",
  "See figures pulled from your accounting software, once you connect it",
];

export default function LoginPage() {
  return (
    <>
      <PageHeader
        eyebrow="Client login"
        title="Sign in to the client portal."
        lede="Accounts are created by the practice. There is no public self-signup. Staff sign-in requires a second factor."
      />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 lg:grid-cols-12">
        <section className="rounded-2xl border border-midnight/10 bg-white p-6 lg:col-span-7" aria-labelledby="portal-heading">
          <h2 id="portal-heading" className="font-serif text-3xl text-midnight">
            What the portal will do
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
            {later.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-6 text-base leading-relaxed text-muted">
            Clients will be invited by the practice. There will be no public self-signup. Staff sign-in will require a second factor.
          </p>
          <div className="mt-6">
            <Button href="/portal/login" variant="primary">Sign in to the portal</Button>
          </div>
        </section>
        <aside className="rounded-2xl bg-midnight p-6 text-sand lg:col-span-5">
          <h2 className="font-serif text-2xl">Need something now?</h2>
          <p className="mt-3 text-sm leading-relaxed text-sand">
            Write to the practice or request a consultation. If you already have a manager, use the address on your engagement letter.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Button href="/contact" variant="secondary">Contact</Button>
            <Link href="/book" className="inline-flex min-h-11 items-center justify-center rounded-full border border-sand/70 px-5 text-sm font-semibold text-sand">
              Book a consultation
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
