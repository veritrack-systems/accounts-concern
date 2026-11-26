import type { Metadata } from "next";
import { Building2, ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = { title: "Property opportunities", description: "Explore residential, commercial and investment property opportunities and enquire with our team.", alternates: { canonical: "/properties" } };
export default function PropertiesPage() {
  return <>
    <PageHeader eyebrow="Investment in properties" title="Find your next property opportunity." lede="A carefully presented selection of residential, commercial and investment properties, with information and photographs to support your search." />
    <section className="site-container section-space">
      <div className="grid gap-8 sm:grid-cols-3">{[["Residential", "Family homes and residential buildings."],["Commercial", "Office spaces and commercial buildings."],["Investment", "Properties for your wider investment plans."]].map(([title,text]) => <div key={title} className="border-t border-line pt-6"><h2 className="font-serif text-2xl text-burgundy-deep">{title}</h2><p className="mt-3 text-base leading-7 text-muted">{text}</p></div>)}</div>
      <div className="mt-12 border border-line bg-white px-7 py-12 text-center">
        <Building2 className="mx-auto size-9 text-burgundy" strokeWidth={1} aria-hidden="true" />
        <h2 className="mt-5 font-serif text-3xl text-burgundy-deep">Our gallery is being prepared.</h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-7 text-muted">There are no published listings yet. Contact our team to discuss your property needs, request further information or enquire about acquisition support.</p>
        <Button href="/contact" className="mt-7">Enquire about a property <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
      </div>
    </section>
  </>;
}
