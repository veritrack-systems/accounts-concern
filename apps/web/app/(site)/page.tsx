import Link from "next/link";
import { firm } from "@/config/firm";
import { Button } from "@/components/ui/button";
import { Mark } from "@/components/mark";
import { formatInsightDate, getInsights } from "@/lib/insights";
import { industries } from "@/lib/industries";
import { services } from "@/lib/services";

const steps = [
  {
    number: "01",
    title: "A scoped conversation",
    text: "We agree what the file covers, who does what, and when you will hear from us. No open-ended retainer unless you ask for one.",
  },
  {
    number: "02",
    title: "A monthly rhythm",
    text: "Books, payroll and the GRA return stay on a calendar. You see the figures before the deadline, not after it.",
  },
  {
    number: "03",
    title: "A year that closes",
    text: "The accounts, the tax computation and the auditor's requests come from the same ledger.",
  },
];

export default function HomePage() {
  const featured = getInsights()[0];

  return (
    <>
      <section className="bg-midnight text-sand">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 py-16 md:grid-cols-12 md:py-24">
          <div className="md:col-span-7">
            {firm.tagline ? (
              <p className="font-serif text-sm tracking-[0.18em] text-gold uppercase">{firm.tagline}</p>
            ) : null}
            <h1 className="mt-4 max-w-xl font-serif text-4xl leading-[1.12] text-sand md:text-6xl">
              Accounts, tax and payroll, kept in order.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-sand">
              A Ghanaian practice for businesses that want the monthly books, the GRA filings and the year-end to come from one file.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button href="/book">Book a consultation</Button>
              <Button href="/services" variant="outlineLight">
                View services
              </Button>
            </div>
          </div>
          <aside className="rounded-3xl border border-white/20 p-6 md:col-span-5">
            <Mark className="size-16" title="Kente weave mark" />
            <ul className="mt-6 space-y-4">
              {[
                ["Books", "Kept current through the year, in cedis."],
                ["Filings", "VAT, PAYE, SSNIT and the annual return, on the GRA calendar."],
                ["A manager", "One person responsible for the file, and a written note with the figures."],
              ].map(([title, text]) => (
                <li key={title}>
                  <p className="font-semibold text-gold">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-sand">{text}</p>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-16" aria-labelledby="services-heading">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-semibold tracking-[0.16em] text-clay uppercase">Services</p>
            <h2 id="services-heading" className="mt-2 font-serif text-3xl text-midnight md:text-4xl">
              The work on a typical file
            </h2>
          </div>
          <Link href="/services" className="text-sm font-semibold text-clay underline underline-offset-4">
            All services
          </Link>
        </div>
        <ol className="mt-8 divide-y divide-midnight/10 border-y border-midnight/10">
          {services.map((service, index) => (
            <li key={service.slug}>
              <Link href={`/services/${service.slug}`} className="grid gap-2 py-6 md:grid-cols-12 md:items-baseline">
                <span className="font-serif text-lg text-clay md:col-span-1">{String(index + 1).padStart(2, "0")}</span>
                <span className="font-serif text-2xl text-midnight md:col-span-4">{service.title}</span>
                <span className="text-base leading-relaxed text-muted md:col-span-7">{service.short}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-midnight/10 bg-white" aria-labelledby="method-heading">
        <div className="mx-auto w-full max-w-6xl px-5 py-16">
          <h2 id="method-heading" className="font-serif text-3xl text-midnight md:text-4xl">
            How an engagement runs
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {steps.map((step) => (
              <li key={step.number}>
                <p className="font-serif text-3xl text-forest">{step.number}</p>
                <h3 className="mt-3 font-serif text-2xl text-midnight">{step.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-16" aria-labelledby="industries-heading">
        <h2 id="industries-heading" className="font-serif text-3xl text-midnight md:text-4xl">
          Industries we already know how to file for
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {industries.map((industry) => (
            <li key={industry.slug} className="rounded-2xl border border-midnight/10 bg-white p-5">
              <h3 className="font-serif text-xl text-midnight">{industry.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{industry.summary}</p>
            </li>
          ))}
        </ul>
        <Link href="/industries" className="mt-6 inline-block text-sm font-semibold text-clay underline underline-offset-4">
          Read the industry notes
        </Link>
      </section>

      {featured ? (
        <section className="border-t border-midnight/10 bg-white" aria-labelledby="insight-heading">
          <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-16 md:grid-cols-12 md:items-center">
            <div className="md:col-span-4">
              <p className="text-sm font-semibold tracking-[0.16em] text-clay uppercase">Insights</p>
              <h2 id="insight-heading" className="mt-2 font-serif text-3xl text-midnight">
                From the notebook
              </h2>
            </div>
            <article className="md:col-span-8">
              <p className="text-sm text-muted">
                {formatInsightDate(featured.date)} · {featured.minutes} min read
              </p>
              <h3 className="mt-2 font-serif text-2xl text-midnight">
                <Link href={`/insights/${featured.slug}`} className="hover:text-clay">
                  {featured.title}
                </Link>
              </h3>
              <p className="mt-3 text-base leading-relaxed text-muted">{featured.description}</p>
            </article>
          </div>
        </section>
      ) : null}

      <section className="bg-midnight text-sand" aria-labelledby="cta-heading">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="cta-heading" className="font-serif text-3xl md:text-4xl">
              Tell us what the file needs.
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-sand">
              A consultation request is a note, not a confirmed meeting. We reply to arrange a time.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/book">Book a consultation</Button>
            <Button href="/contact" variant="outlineLight">
              Write to us
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
