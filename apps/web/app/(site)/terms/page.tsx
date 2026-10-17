import type { Metadata } from "next";
import { firm } from "@/config/firm";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { formatAddressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "Terms of use for this website. Engagement terms are agreed separately.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Terms"
        title="Terms of use"
        lede="These terms cover use of this website. They are a working draft. Work for a client is covered by an engagement letter, not by this page."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <InfoNotice>
          If a sentence here conflicts with a signed engagement letter, the letter wins for that engagement.
        </InfoNotice>
        <section aria-labelledby="site-heading">
          <h2 id="site-heading" className="font-serif text-3xl text-midnight">The site</h2>
          <p className="mt-3">
            This website is published by {firm.name}, {formatAddressLine()}. It describes the practice and lets you send a message or request a consultation. A request does not create a client relationship and does not reserve a time.
          </p>
        </section>
        <section aria-labelledby="info-heading">
          <h2 id="info-heading" className="font-serif text-3xl text-midnight">Information, not advice</h2>
          <p className="mt-3">
            Articles, service descriptions and the tax calendar are general information about ordinary Ghanaian filings. They are not advice for your facts, and they can go out of date when the Ghana Revenue Authority changes a rate or a date. Do not file on the strength of a page.
          </p>
        </section>
        <section aria-labelledby="use-heading">
          <h2 id="use-heading" className="font-serif text-3xl text-midnight">Acceptable use</h2>
          <p className="mt-3">
            Do not misuse the forms, attempt to break into the site, or send unlawful or malicious content. We may ignore a message that fails the spam check or the rate limit.
          </p>
        </section>
        <section aria-labelledby="liability-heading">
          <h2 id="liability-heading" className="font-serif text-3xl text-midnight">Liability</h2>
          <p className="mt-3">
            The site is provided as a public description of the practice. To the extent the law allows, we are not liable for loss arising only from use of the public pages. Liability for paid work is set in the engagement letter. Nothing here limits liability that Ghanaian law does not allow us to limit.
          </p>
        </section>
        <section aria-labelledby="law-heading">
          <h2 id="law-heading" className="font-serif text-3xl text-midnight">Law</h2>
          <p className="mt-3">
            These terms are governed by the laws of the Republic of Ghana. The courts of Ghana have jurisdiction, without affecting any right you have as a consumer or data subject.
          </p>
        </section>
      </div>
    </>
  );
}
