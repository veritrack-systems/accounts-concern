import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { services } from "@/lib/services";

export const metadata: Metadata = {
  title: "Services",
  description: "Accounting, final accounts, GRA tax, payroll, audit support and advisory.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Services"
        title="Six ways a file usually starts."
        lede="You can engage us for one of these, or for the set. The scope is written down before the work starts."
      />
      <div className="mx-auto w-full max-w-6xl px-5 py-14">
        <ul className="grid gap-5 md:grid-cols-2">
          {services.map((service) => (
            <li key={service.slug} className="flex flex-col rounded-2xl border border-midnight/10 bg-white p-6">
              <h2 className="font-serif text-2xl text-midnight">
                <Link href={`/services/${service.slug}`} className="hover:text-clay">
                  {service.title}
                </Link>
              </h2>
              <p className="mt-3 flex-1 text-base leading-relaxed text-muted">{service.summary}</p>
              <Link href={`/services/${service.slug}`} className="mt-5 text-sm font-semibold text-clay underline underline-offset-4">
                What is included
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
