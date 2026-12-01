import type { Metadata } from "next";
import Link from "next/link";
import { firm } from "@/config/firm";
import { PageHeader } from "@/components/page-header";
import { formatAddressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "Terms of use for this website. Engagement terms are agreed separately.",
  alternates: { canonical: "/terms" },
};

const link = "font-semibold text-clay underline underline-offset-4";

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Terms"
        title="Terms of use"
        lede="These terms cover your use of this website. A signed engagement letter sets the terms for professional services."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <section aria-labelledby="site-heading">
          <h2 id="site-heading" className="font-serif text-3xl text-midnight">Website operator and enquiries</h2>
          <p className="mt-3">
            This website is published by [CONFIRM: legal name of website operator], trading as {firm.name},
            at {formatAddressLine()}. You can reach us at <a className={link} href={`mailto:${firm.email}`}>{firm.email}</a>.
            A consultation request is provisional until we confirm a time. A client relationship starts when both parties agree to an engagement.
          </p>
        </section>
        <section aria-labelledby="info-heading">
          <h2 id="info-heading" className="font-serif text-3xl text-midnight">Professional information</h2>
          <p className="mt-3">
            Articles, service details and the tax calendar provide general information. Rules and deadlines can change,
            and your circumstances may affect which rules apply. Check current requirements with the relevant authority and
            seek advice for your circumstances before acting on information from this site.
          </p>
        </section>
        <section aria-labelledby="use-heading">
          <h2 id="use-heading" className="font-serif text-3xl text-midnight">Acceptable use</h2>
          <p className="mt-3">
            Use the site lawfully. Do not impersonate anyone, send harmful or unlawful content, disrupt the site, or
            attempt to access restricted systems. We may reject submissions that fail the security check or exceed the submission limit.
          </p>
        </section>
        <section aria-labelledby="privacy-heading">
          <h2 id="privacy-heading" className="font-serif text-3xl text-midnight">Personal data</h2>
          <p className="mt-3">
            Our <Link className={link} href="/privacy">privacy notice</Link> explains how we handle information you share
            through this site and your rights under Ghana’s Data Protection Act, 2012 (Act 843).
          </p>
        </section>
        <section aria-labelledby="liability-heading">
          <h2 id="liability-heading" className="font-serif text-3xl text-midnight">Liability</h2>
          <p className="mt-3">
            To the extent permitted by Ghanaian law, we exclude liability arising from reliance on general information on this site.
            Liability for professional services is governed by the applicable engagement letter and the law.
            You retain any rights and remedies that cannot lawfully be excluded.
          </p>
        </section>
        <section aria-labelledby="law-heading">
          <h2 id="law-heading" className="font-serif text-3xl text-midnight">Governing law</h2>
          <p className="mt-3">
            The laws of the Republic of Ghana govern these terms. The courts of Ghana have jurisdiction,
            subject to any mandatory rights or remedies that apply to you.
          </p>
        </section>
      </div>
    </>
  );
}
