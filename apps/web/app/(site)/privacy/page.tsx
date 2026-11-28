import type { Metadata } from "next";
import Link from "next/link";
import { firm } from "@/config/firm";
import { PageHeader } from "@/components/page-header";
import { formatAddressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How the practice handles personal data collected through this website.",
  alternates: { canonical: "/privacy" },
};

const link = "font-semibold text-clay underline underline-offset-4";

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title="Privacy notice"
        lede="This notice explains how we handle personal data when you use this website and how to exercise your rights under Ghana’s Data Protection Act, 2012 (Act 843)."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <section aria-labelledby="who-heading">
          <h2 id="who-heading" className="font-serif text-3xl text-midnight">Who is responsible</h2>
          <p className="mt-3">
            The data controller for this website is [CONFIRM: registered data controller name],
            trading as {firm.name}. Our contact address is {formatAddressLine()}.
            Our Data Protection Commission registration number is [CONFIRM: DPC registration number].
            Contact us at <a className={link} href={`mailto:${firm.email}`}>{firm.email}</a>{" "}
            or <a className={link} href={`tel:${firm.phoneE164}`}>{firm.phone}</a>.
          </p>
        </section>
        <section aria-labelledby="what-heading">
          <h2 id="what-heading" className="font-serif text-3xl text-midnight">What we collect and why</h2>
          <p className="mt-3">
            If you use the contact form, we collect your name, email and message, and your phone number if you provide it.
            For a consultation request, we collect your name, email, phone number, preferred date, meeting format and topic,
            along with any notes you choose to include. We ask for your consent before submitting the form so we can respond
            or arrange a conversation. Required fields are marked. If you leave one out, we cannot accept the form.
            You can contact us directly using the details above.
          </p>
          <p className="mt-3">
            We use Cloudflare Turnstile and limit how often a network can submit the forms to prevent spam.
            Our enquiry and rate-limit records hold a derived value from the IP address for this purpose.
            Browser storage and the security check are described in our <Link className={link} href="/cookies">cookie notice</Link>.
          </p>
        </section>
        <section aria-labelledby="how-heading">
          <h2 id="how-heading" className="font-serif text-3xl text-midnight">Who receives the information and how long we keep it</h2>
          <p className="mt-3">
            Staff who handle enquiries can access submissions, and the practice receives an email with the details.
            Website, API, database and email providers process information to run the site and deliver messages.
            Cloudflare processes technical information to check for automated submissions.
            [CONFIRM: locations where these providers process enquiry data and safeguards for any transfers outside Ghana].
            We may disclose information when required by law.
          </p>
          <p className="mt-3">
            We keep enquiries while following up and for [CONFIRM: enquiry, email, log and backup retention periods].
            If your enquiry leads to an engagement, we will explain how we handle your client records separately.
          </p>
        </section>
        <section aria-labelledby="rights-heading">
          <h2 id="rights-heading" className="font-serif text-3xl text-midnight">Your rights</h2>
          <p className="mt-3">
            You can ask us for a copy of your personal data or ask us to correct inaccurate information.
            You can ask us to delete or stop using your data where Act 843 gives you that right.
            You can also withdraw consent or object to processing as provided by the Act.
            Use the email address above. We may ask you to verify your identity before we release or change information.
            You can also complain to Ghana’s <a className={link} href="https://dpc.gov.gh/for-individuals/">Data Protection Commission</a>.
          </p>
        </section>
        <section aria-labelledby="security-heading">
          <h2 id="security-heading" className="font-serif text-3xl text-midnight">Sending information securely</h2>
          <p className="mt-3">
            We use HTTPS for the public site and check submissions for abuse. If you need to share tax records,
            identity documents or financial account details, ask us for a secure way to send them.
          </p>
        </section>
      </div>
    </>
  );
}
