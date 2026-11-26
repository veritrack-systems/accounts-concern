import type { Metadata } from "next";
import Link from "next/link";
import { Check, ArrowUpRight, ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { InfoNotice } from "@/components/info-notice";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getService, services } from "@/lib/services";
type Params = { slug: string };
export function generateStaticParams(): Params[] { return services.map(service => ({ slug: service.slug })); }
export const dynamicParams = false;
export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const service = getService((await params).slug);
  return service ? { title: service.title, description: service.short, alternates: { canonical: `/services/${service.slug}` } } : {};
}
export default async function ServicePage({ params }: { params: Promise<Params> }) {
  const service = getService((await params).slug);
  if (!service) notFound();
  return <>
    <PageHeader eyebrow="Our expertise" title={service.title} lede={service.short} />
    <div className="site-container grid gap-12 py-14 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-10">
        <Link href="/services" className="editorial-link"><ArrowLeft aria-hidden="true" /> All services</Link>
        <section aria-labelledby="overview-heading"><h2 id="overview-heading" className="font-serif text-3xl text-burgundy-deep">Expertise that works for you.</h2>
          {service.overview.map(p => <p key={p} className="mt-4 text-base leading-8 text-muted">{p}</p>)}</section>
        <section aria-labelledby="includes-heading"><h2 id="includes-heading" className="font-serif text-3xl text-burgundy-deep">How we can help</h2>
          <ul className="mt-5 divide-y divide-line border-y border-line">{service.includes.map(item => <li key={item} className="flex gap-3 py-3.5 text-base leading-7 text-muted"><Check className="mt-1.5 size-4 shrink-0 text-burgundy" aria-hidden="true" />{item}</li>)}</ul></section>
        <section className="border border-line bg-white p-7" aria-labelledby="benefits-heading"><p className="eyebrow">The difference it makes</p><h2 id="benefits-heading" className="mt-3 font-serif text-3xl text-burgundy-deep">Value for you and your business.</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">{service.benefits.map(item => <li key={item} className="flex gap-3 text-base leading-7 text-muted"><Check className="mt-1.5 size-4 shrink-0 text-burgundy" aria-hidden="true" />{item}</li>)}</ul></section>
        <section aria-labelledby="prepare-heading"><h2 id="prepare-heading" className="font-serif text-3xl text-burgundy-deep">Preparing for our conversation</h2><ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-muted">{service.prepare.map(item => <li key={item}>{item}</li>)}</ul></section>
        <InfoNotice>Services are scoped to your circumstances and applicable professional requirements. This information describes our work and does not replace advice or an engagement letter.</InfoNotice>
      </div>
      <aside className="h-fit border border-line bg-parchment p-7 lg:sticky lg:top-8">
        <p className="eyebrow">Start here</p><h2 className="mt-4 font-serif text-3xl leading-tight text-burgundy-deep">Let’s understand<br />what you need.</h2>
        <p className="mt-4 text-base leading-7 text-muted">{service.audience}</p>
        <Button href={`/book?topic=${service.bookingTopic}`} className="mt-7 w-full text-left leading-5">{service.cta}<ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /></Button>
        <Link href="/contact" className="editorial-link mt-4">Have a question? Contact us <ArrowUpRight aria-hidden="true" /></Link>
      </aside>
    </div>
  </>;
}
