import type { Metadata } from "next";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { obligations } from "@/lib/tax-calendar";
import { getCalendarTaxRules } from "@/lib/tax-rules";

export const metadata: Metadata = {
  title: "Tax calendar",
  description: "Recurring Ghana Revenue Authority deadlines for PAYE, withholding, SSNIT, VAT and income tax.",
  alternates: { canonical: "/tax-calendar" },
};

export default async function TaxCalendarPage() {
  const rules = await getCalendarTaxRules();
  return (
    <>
      <PageHeader
        eyebrow="Tax calendar"
        title="The dates a Ghanaian file usually has to meet."
        lede="These are the ordinary statutory deadlines. A date that falls on a weekend or holiday, or a GRA notice that moves a levy, can change what you actually file."
      />
      <div className="mx-auto w-full max-w-6xl space-y-8 px-5 py-14">
        <InfoNotice>
          General information only, not a filing position. Confirm the current rule on the GRA tax calendar before you rely on a date. Where a deadline falls on a weekend or public holiday, follow the GRA practice for that period.
        </InfoNotice>
        <div
          role="region"
          aria-label="Recurring Ghana tax deadlines"
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-midnight/10 bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burgundy"
        >
          <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
            <caption className="sr-only">Recurring Ghana tax deadlines</caption>
            <thead className="bg-midnight text-sand">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Obligation</th>
                <th scope="col" className="px-4 py-3 font-semibold">Cadence</th>
                <th scope="col" className="px-4 py-3 font-semibold">Due</th>
                <th scope="col" className="px-4 py-3 font-semibold">Who</th>
              </tr>
            </thead>
            <tbody>
              {obligations.map((item) => (
                <tr key={item.id} className="border-t border-midnight/10 align-top">
                  <th scope="row" className="px-4 py-4 font-semibold text-midnight">
                    {item.name}
                    <span className="mt-1 block font-normal text-muted">{item.notes}</span>
                  </th>
                  <td className="px-4 py-4 text-midnight">{item.cadence}</td>
                  <td className="px-4 py-4 text-midnight">{item.due}</td>
                  <td className="px-4 py-4 text-muted">{item.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section aria-labelledby="calendar-rates">
          <h2 id="calendar-rates" className="font-serif text-2xl text-midnight">VAT and levy rates</h2>
          {rules.length ? (
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
              {rules.map((rule) => (
                <li key={rule.code}>
                  <strong className="text-midnight">{rule.name}</strong>
                  {` · ${Number(rule.rate)}% · ${rule.basis}`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Rates are currently unavailable here. Check the current GRA guidance for your filing period.
            </p>
          )}
        </section>
        <p className="text-sm leading-relaxed text-muted">
          Source notes: GRA publications on PAYE and corporate income tax, and the GRA online tax calendar (the 15th for PAYE and withholding, the 21st for excise, and the month-end for VAT/NHIL). SSNIT contributions are shown on the statutory 14-day remittance.
        </p>
        <p>
          <a className="text-sm font-semibold text-clay underline underline-offset-4" href="https://gra.gov.gh/online-tools/tax-calendar/">
            GRA tax calendar
          </a>
        </p>
      </div>
    </>
  );
}
