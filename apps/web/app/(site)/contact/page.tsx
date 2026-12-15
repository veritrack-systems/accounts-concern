import type { Metadata } from "next";
import { headers } from "next/headers";
import { MapPin, Phone, Mail, ArrowUpRight } from "lucide-react";
import { firm, contactLines, partners, whatsappUrl } from "@/config/firm";
import { propertyListings } from "@/config/properties";
import { ContactForm } from "@/components/contact-form";
import { PageHeader } from "@/components/page-header";
export const metadata: Metadata = { title: "Contact", description: "Call, message or visit our Accra office to discuss accounting, audit, tax or advisory support.", alternates: { canonical: "/contact" } };
export default async function ContactPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { property } = await searchParams;
  const listing = propertyListings.find((entry) => entry.slug === property);
  const initialMessage = listing ? `I’d like to enquire about ${listing.title} in ${listing.location}.\n\n` : undefined;
  const nonce = (await headers()).get("x-nonce") ?? "";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(firm.address.street + ", " + firm.address.locality + ", " + firm.address.country)}`;
  return <>
    <PageHeader eyebrow="Get in touch" title="Every good partnership starts with a conversation." lede="Tell us about your business, your questions or your next step. We’ll help you find the right support." />
    <div className="site-container grid gap-14 py-14 lg:grid-cols-[1.1fr_1fr]">
      <div><h2 className="mb-5 font-serif text-3xl text-burgundy-deep">Send us a message.</h2><ContactForm nonce={nonce} initialMessage={initialMessage} /></div>
      <aside className="space-y-8">
        <section className="border-b border-line pb-8"><p className="eyebrow flex items-center gap-2"><MapPin className="size-3.5" aria-hidden="true" /> Visit our office</p><address className="mt-4 text-base not-italic leading-8 text-muted"><span className="block">{firm.address.street}</span><span className="mt-3 block">{firm.address.postalAddress}</span></address><a href={mapsUrl} className="editorial-link mt-3" target="_blank" rel="noopener noreferrer">Get directions <ArrowUpRight aria-hidden="true" /></a></section>
        <section className="border-b border-line pb-8"><p className="eyebrow flex items-center gap-2"><Phone className="size-3.5" aria-hidden="true" /> Call or message</p>
          {contactLines.map(line => <div key={line.label} className="mt-4"><span className="block text-sm text-muted">{line.label}</span><a href={`tel:${line.phoneE164}`} className="mt-1 inline-block font-serif text-2xl text-burgundy">{line.phone}</a></div>)}
          <a className="editorial-link mt-4" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Chat on WhatsApp <ArrowUpRight aria-hidden="true" /></a>
        </section>
        <section className="border-b border-line pb-8"><p className="eyebrow flex items-center gap-2"><Mail className="size-3.5" aria-hidden="true" /> Email us</p>
          <div className="mt-4 space-y-4 text-sm">
            <div><span className="block text-muted">General enquiries</span><a className="mt-1 block text-burgundy underline underline-offset-4" href={`mailto:${firm.email}`}>{firm.email}</a><a className="mt-1 block text-burgundy underline underline-offset-4" href={`mailto:${firm.consultationsEmail}`}>{firm.consultationsEmail}</a></div>
            <div><span className="block text-muted">Consultations</span><a className="mt-1 block text-burgundy underline underline-offset-4" href={`mailto:${firm.consultationsEmail}`}>{firm.consultationsEmail}</a></div>
            <div><span className="block text-muted">Help and support</span><a className="mt-1 block text-burgundy underline underline-offset-4" href={`mailto:${firm.supportEmail}`}>{firm.supportEmail}</a></div>
          </div>
        </section>
        <section><p className="eyebrow flex items-center gap-2"><Mail className="size-3.5" aria-hidden="true" /> Speak with a partner</p>
          {partners.map(partner => <div key={partner.fullName} className="mt-5"><h3 className="font-serif text-xl text-burgundy-deep">{partner.fullName}</h3><p className="mt-1 text-sm text-muted">{partner.title}</p><a href={`mailto:${partner.email}`} className="mt-2 block text-sm text-burgundy underline underline-offset-4">{partner.email}</a><a href={`tel:${partner.phoneE164}`} className="mt-2 inline-block text-sm text-muted">{partner.phone}</a></div>)}
        </section>
      </aside>
    </div>
  </>;
}
