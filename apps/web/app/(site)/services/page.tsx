import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ServiceCards } from "@/components/service-cards";
import { ConsultationCta } from "@/components/consultation-cta";
export const metadata: Metadata = {
  title: "Services", description: "Accounting, bookkeeping, taxation, internal audit outsourcing, external audit and business advisory in Ghana.",
  alternates: { canonical: "/services" },
};
export default function ServicesPage() {
  return <>
    <PageHeader eyebrow="Our expertise" title="Sound foundations. Lasting confidence." lede="Six complementary services, one commitment to your financial wellbeing. We agree the scope of every engagement around your needs." />
    <section className="site-container pb-20 pt-5" aria-label="Our services"><ServiceCards headingLevel={2} /></section>
    <ConsultationCta />
  </>;
}
