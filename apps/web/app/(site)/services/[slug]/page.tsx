import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getService, services } from "@/lib/services";
import { payeMonthlyBands } from "@/lib/tax-calendar";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return services.map((service) => ({ slug: service.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) return {};
  return {
    title: service.title,
    description: service.summary,
    alternates: { canonical: `/services/${service.slug}` },
  };
}

export default async function ServicePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  return (
    <>
      <PageHeader eyebrow="Services" title={service.title} lede={service.summary} />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-5 py-14 lg:grid lg:grid-cols-12">
        <div className="min-w-0 space-y-10 lg:col-span-8">
          <section aria-labelledby="audience-heading">
            <h2 id="audience-heading" className="font-serif text-3xl text-midnight">
              Who it is for
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">{service.audience}</p>
          </section>
          <section aria-labelledby="includes-heading">
            <h2 id="includes-heading" className="font-serif text-3xl text-midnight">
              What is included
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
              {service.includes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          {service.slug === "payroll" ? <PayeTable /> : null}
          {service.slug === "tax-vat" ? (
            <InfoNotice>
              Standard VAT is 15%, NHIL is 2.5% and GETFund is 2.5%. The COVID-19 levy should be confirmed against a current GRA notice. The standard corporate income tax rate is 25%, with other rates for some sectors.
            </InfoNotice>
          ) : null}
          <section aria-labelledby="prepare-heading">
            <h2 id="prepare-heading" className="font-serif text-3xl text-midnight">
              What we need from you
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
              {service.prepare.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <InfoNotice>
            This page describes the service. It is not an engagement letter and it is not advice for your facts.
          </InfoNotice>
        </div>
        <aside className="h-fit rounded-2xl bg-midnight p-6 text-sand lg:col-span-4">
          <h2 className="font-serif text-2xl">Start with a conversation</h2>
          <p className="mt-3 text-sm leading-relaxed text-sand">
            Tell us the year-end, whether you are registered for VAT, and what is already late. We will say whether we can take the file.
          </p>
          <div className="mt-6">
            <Button href="/book">Book a consultation</Button>
          </div>
          <p className="mt-6 text-sm">
            <Link href="/services" className="text-gold underline underline-offset-4">
              All services
            </Link>
          </p>
        </aside>
      </div>
    </>
  );
}

function PayeTable() {
  return (
    <section aria-labelledby="paye-heading">
      <h2 id="paye-heading" className="font-serif text-3xl text-midnight">
        Monthly PAYE bands, 2026
      </h2>
      <p className="mt-3 text-base leading-relaxed text-muted">
        Published by the Ghana Revenue Authority for the 2026 year of assessment, effective 1 September 2026. We re-check the table before each payroll.
      </p>
      <div className="mt-4 max-w-full overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
          <caption className="sr-only">Monthly chargeable income bands and rates for resident individuals, year of assessment 2026</caption>
          <thead className="bg-midnight text-sand">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Slice</th>
              <th scope="col" className="px-4 py-3 font-semibold">Chargeable income (GHS)</th>
              <th scope="col" className="px-4 py-3 font-semibold">Rate</th>
            </tr>
          </thead>
          <tbody>
            {payeMonthlyBands.map((band) => (
              <tr key={band.slice + band.chargeable} className="border-b border-midnight/10 bg-white">
                <th scope="row" className="px-4 py-3 font-semibold text-midnight">{band.slice}</th>
                <td className="px-4 py-3 text-muted">{band.chargeable}</td>
                <td className="px-4 py-3 text-midnight">{band.rate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
