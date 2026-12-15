import type { Metadata } from "next";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { obligations, otherRemittances } from "@/lib/tax-calendar";
import { getCalendarTaxRules } from "@/lib/tax-rules";

export const metadata: Metadata = {
  title: "Know your tax returns and the filing dates",
  description:
    "GRA tax return types and filing dates for companies, individuals, partnerships, employers, petroleum operators, VAT-registered suppliers and communications service providers.",
  alternates: { canonical: "/tax-calendar" },
};

export default async function TaxCalendarPage() {
  const rules = await getCalendarTaxRules();
  return (
    <>
      <PageHeader
        eyebrow="Tax calendar"
        title="Know your tax returns and the filing dates"
        lede="The GRA’s return types and filing periods, from corporate and personal income tax to PAYE, VAT, withholding, excise and communications service tax."
      />
      <div className="mx-auto w-full max-w-6xl space-y-8 px-5 py-14">
        <InfoNotice>
          General information only, not a filing position. Confirm the current rule on the GRA tax calendar before you rely on a date. Where a deadline falls on a weekend or public holiday, follow the GRA practice for that period.
        </InfoNotice>
        <div
          role="region"
          aria-label="GRA tax return types and filing dates"
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-midnight/10 bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burgundy"
        >
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <caption className="sr-only">GRA tax return types and filing dates</caption>
            <thead className="bg-midnight text-sand">
              <tr>
                <th scope="col" className="px-3 py-3 text-right font-semibold">No.</th>
                <th scope="col" className="px-4 py-3 font-semibold">Type of tax return</th>
                <th scope="col" className="px-4 py-3 font-semibold">Cadence</th>
                <th scope="col" className="px-4 py-3 font-semibold">Due / filing period</th>
                <th scope="col" className="px-4 py-3 font-semibold">Who</th>
              </tr>
            </thead>
            <tbody>
              {obligations.map((item) => (
                <tr key={item.id} className="border-t border-midnight/10">
                  <td className="px-3 py-4 text-right align-top tabular-nums text-muted">{item.number}</td>
                  <th scope="row" className="px-4 py-4 align-top font-semibold text-midnight">
                    {item.name}
                    {item.notes ? <span className="mt-1 block font-normal text-muted">{item.notes}</span> : null}
                  </th>
                  <td className="px-4 py-4 align-top text-midnight">{item.cadence}</td>
                  <td className="px-4 py-4 align-top text-midnight">{item.due}</td>
                  <td className="px-4 py-4 align-top text-muted">{item.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section aria-labelledby="cit-instalments">
          <h2 id="cit-instalments" className="font-serif text-2xl text-midnight">Company income tax instalments</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Quarterly instalments are due by the last day of the 3rd, 6th, 9th and 12th months of the basis
            period. A December year-end means 31 March, 30 June, 30 September and 31 December. The amounts
            follow the provisional self-assessment.
          </p>
        </section>

        <section aria-labelledby="other-remittances">
          <h2 id="other-remittances" className="font-serif text-2xl text-midnight">Other statutory remittances</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            SSNIT is not a GRA return, so it sits outside the table above.
          </p>
          <ul className="mt-4 space-y-3">
            {otherRemittances.map((item) => (
              <li key={item.id} className="rounded-2xl border border-midnight/10 bg-white p-4 text-sm">
                <strong className="text-midnight">{item.name}</strong>
                <span className="text-muted">{` · ${item.cadence} · ${item.due}`}</span>
                <p className="mt-2 leading-relaxed text-muted">{item.notes}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="where-to-file">
          <h2 id="where-to-file" className="font-serif text-2xl text-midnight">Where to file your tax returns</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            File through the Ghana Taxpayer’s App or the{" "}
            <a className="font-semibold text-clay underline underline-offset-4" href="https://taxpayersportal.com">
              GRA Taxpayers’ Portal
            </a>
            . Sign in with your Ghana Card ID, select the return type, attach the required documents, confirm and
            submit. Pay the generated bill through the portal or the ghana.gov.gh platform.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            For assistance, contact the nearest GRA Taxpayer Service Centre (TSC).
          </p>
        </section>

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
          Sources: the GRA leaflet “Know your tax returns and the filing dates” and the GRA online tax calendar.
          SSNIT is shown separately because it is not a GRA return.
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
