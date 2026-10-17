import type { Metadata } from "next";
import { firm } from "@/config/firm";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { formatAddressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How the practice handles personal data collected through this website.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title="Privacy notice"
        lede="This notice covers personal data collected through this website. It is a working draft for the firm to adopt. It is not a substitute for registration or advice under the Data Protection Act, 2012 (Act 843)."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <InfoNotice>
          The Data Protection Commission registration, and any client-file notice, sit outside this page. Ask the practice if you need the notice that covers an engagement.
        </InfoNotice>
        <section aria-labelledby="who-heading">
          <h2 id="who-heading" className="font-serif text-3xl text-midnight">Who is responsible</h2>
          <p className="mt-3">
            The controller for this website is {firm.name}, {formatAddressLine()}. Email{" "}
            <a className="font-semibold text-clay underline underline-offset-4" href={`mailto:${firm.email}`}>
              {firm.email}
            </a>{" "}
            or call{" "}
            <a className="font-semibold text-clay underline underline-offset-4" href={`tel:${firm.phoneE164}`}>
              {firm.phone}
            </a>
            .
          </p>
        </section>
        <section aria-labelledby="what-heading">
          <h2 id="what-heading" className="font-serif text-3xl text-midnight">What we collect</h2>
          <p className="mt-3">
            The contact and consultation forms collect your name, email address, phone number if you give one, the message or booking details, and your confirmation that we may use them to reply. We also store a hash of the network address, not the address itself, so the form can be limited to five submissions an hour. We do not ask for a Ghana Card number, a TIN, or a password on this site.
          </p>
        </section>
        <section aria-labelledby="why-heading">
          <h2 id="why-heading" className="font-serif text-3xl text-midnight">Why</h2>
          <p className="mt-3">
            We use the form to answer you and, if you asked for a consultation, to propose a time. The legal basis we rely on is your consent, given by the checkbox, and the steps needed before a possible engagement. You can withdraw consent by writing to the email above. Withdrawal does not affect a reply already sent.
          </p>
        </section>
        <section aria-labelledby="how-heading">
          <h2 id="how-heading" className="font-serif text-3xl text-midnight">How long, and who sees it</h2>
          <p className="mt-3">
            Enquiry records are kept so the practice can follow up, and then for up to 24 months unless a client relationship starts. In that case the engagement letter governs the file. The message is emailed to the practice inbox. Hosting and email providers process it on the firm&apos;s instructions. We do not sell the list, and we do not use it to train a model.
          </p>
        </section>
        <section aria-labelledby="rights-heading">
          <h2 id="rights-heading" className="font-serif text-3xl text-midnight">Your rights</h2>
          <p className="mt-3">
            Under Act 843 you can ask for access, correction, or deletion, and you can complain to the Data Protection Commission. Write to the email on this page and say which right you are using. We may need to confirm it is you before we act.
          </p>
        </section>
        <section aria-labelledby="security-heading">
          <h2 id="security-heading" className="font-serif text-3xl text-midnight">Security</h2>
          <p className="mt-3">
            The site is served over HTTPS in production, with a strict content security policy. Form submissions are checked for spam and rate limited. Do not send account numbers, passwords, or copies of identity documents through the public form.
          </p>
        </section>
      </div>
    </>
  );
}
