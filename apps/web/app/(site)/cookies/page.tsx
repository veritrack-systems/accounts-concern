import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Cookies",
  description: "How this website uses browser storage and form security.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Cookies"
        title="Cookie notice"
        lede="This site uses no analytics or advertising cookies."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <section aria-labelledby="storage-heading">
          <h2 id="storage-heading" className="font-serif text-3xl text-midnight">Remembering your acknowledgement</h2>
          <p className="mt-3">
            When you acknowledge the notice, this site saves the choice in your browser’s local storage so it can hide the
            banner next time. You can clear this choice in your browser’s site-data settings. If your browser blocks local
            storage, the banner can appear again.
          </p>
        </section>
        <section aria-labelledby="forms-heading">
          <h2 id="forms-heading" className="font-serif text-3xl text-midnight">Form security</h2>
          <p className="mt-3">
            The contact and consultation pages load Cloudflare Turnstile to check for spam. Cloudflare processes technical
            signals from your browser for this security check, and the form sends the resulting token for verification.
            A successful security check is required to submit either form. See the{" "}
            <a className="font-semibold text-clay underline underline-offset-4" href="https://www.cloudflare.com/turnstile-privacy-policy/">
              Cloudflare Turnstile Privacy Addendum
            </a>{" "}and our{" "}
            <Link className="font-semibold text-clay underline underline-offset-4" href="/privacy">privacy notice</Link>.
          </p>
        </section>
      </div>
    </>
  );
}
