import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { InfoNotice } from "@/components/info-notice";

export const metadata: Metadata = {
  title: "About",
  description: "How the practice is organised, and the roles on a typical engagement.",
  alternates: { canonical: "/about" },
};

const roles = [
  {
    title: "Managing partner",
    text: "Agrees the engagement, signs the practice letters, and is the last reviewer on an audit-support file or a contested assessment.",
  },
  {
    title: "Tax manager",
    text: "Owns VAT, withholding and the income-tax computation. Checks the current GRA position before a return goes in.",
  },
  {
    title: "Client manager",
    text: "Runs the monthly books and payroll, and is the person you write to when a supplier, a banker or an auditor asks for something.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="A practice organised around the file."
        lede="The public site does not stand in for an engagement letter. This page says how the work is divided, and what you can expect once a file is open."
      />
      <div className="mx-auto w-full max-w-6xl space-y-12 px-5 py-14">
        <section className="max-w-3xl space-y-4 text-lg leading-relaxed text-muted" aria-labelledby="practice-heading">
          <h2 id="practice-heading" className="font-serif text-3xl text-midnight">
            What we take on
          </h2>
          <p>
            Most files are owner-managed companies in Ghana: monthly books, payroll, VAT and the annual return. Some add audit support or a short piece of advice. We do not install accounting software on your behalf, and we do not keep a separate set of books that you cannot see.
          </p>
          <p>
            A client portal, for documents and messages, is part of the next phase of this practice system. Until it opens, documents move by the channel agreed in the engagement letter.
          </p>
        </section>

        <section aria-labelledby="roles-heading">
          <h2 id="roles-heading" className="font-serif text-3xl text-midnight">
            Roles on a file
          </h2>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted">
            Named biographies will be published when the firm chooses to. These are the responsibilities, not a list of people.
          </p>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {roles.map((role) => (
              <li key={role.title} className="rounded-2xl border border-midnight/10 bg-white p-5">
                <h3 className="font-serif text-2xl text-midnight">{role.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{role.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="max-w-3xl space-y-4" aria-labelledby="care-heading">
          <h2 id="care-heading" className="font-serif text-3xl text-midnight">
            Confidentiality
          </h2>
          <p className="text-lg leading-relaxed text-muted">
            Client records are used for the engagement they were given for. Personal data is handled under the Data Protection Act, 2012 (Act 843). The privacy notice on this site covers the contact and booking forms. A client file is covered by the engagement letter.
          </p>
          <InfoNotice>
            Nothing on this site is tax, audit or legal advice. A filing position is agreed on a file, against the facts and the rules in force that month.
          </InfoNotice>
        </section>
      </div>
    </>
  );
}
