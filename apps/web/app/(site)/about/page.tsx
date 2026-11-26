import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { firm } from "@/config/firm";
import { PageHeader } from "@/components/page-header";
import { TeamProfiles } from "@/components/team-profiles";
import { ConsultationCta } from "@/components/consultation-cta";
export const metadata: Metadata = { title: "About", description: "Meet our partners and discover the principles behind our accounting, audit, tax and advisory work.", alternates: { canonical: "/about" } };
const values = [
  ["Integrity", "Honesty, transparency and ethical conduct in every professional engagement."],
  ["Professionalism", "Competence, diligence and responsibility in the way we work."],
  ["Confidentiality", "Care for the financial, business and personal information you entrust to us."],
  ["Excellence", "Accuracy, quality and continuous improvement in our service."],
  ["Client focus", "An understanding of your needs, translated into practical solutions."],
  ["Accountability", "Responsibility for our actions and dependable service delivery."],
];
export default function AboutPage() {
  return <>
    <PageHeader eyebrow="About our firm" title="A clear purpose. A shared commitment." lede="Reliable financial solutions. Practical business understanding. Lasting relationships built on integrity." />
    <section className="site-container section-space grid gap-12 lg:grid-cols-[1.1fr_1fr]" aria-labelledby="who-heading">
      <div><p className="eyebrow">Who we are</p><h2 id="who-heading" className="section-heading mt-4">Your financial journey.<br /><em>Our professional concern.</em></h2>
        <p className="mt-6 text-base leading-8 text-muted">{firm.name} is a professional accounting and business advisory firm committed to reliable, efficient and value-driven financial solutions for individuals, SMEs, corporates, NGOs and other institutions.</p>
        <p className="mt-4 text-base leading-8 text-muted">We specialise in accounting, bookkeeping, taxation, internal audit outsourcing, external audit and business advisory. We help you maintain accurate records, meet statutory and regulatory obligations, strengthen controls and achieve sustainable growth.</p>
        <p className="mt-4 text-base leading-8 text-muted">Sound financial management is fundamental to every organisation. We combine technical knowledge, professional expertise and practical business understanding to address your financial and operational needs.</p>
      </div>
      <div className="border-l border-line pl-8">
        <div><p className="eyebrow">Our vision</p><h3 className="mt-4 font-serif text-2xl text-burgundy-deep">Trusted. Respected. Forward-looking.</h3><p className="mt-4 text-base leading-8 text-muted">To become a trusted and respected professional services firm recognised for excellence in accounting, auditing, taxation, business advisory and innovative financial solutions, contributing to the growth and sustainability of businesses.</p></div>
        <div className="mt-9 border-t border-line pt-9"><p className="eyebrow">Our mission</p><h3 className="mt-4 font-serif text-2xl text-burgundy-deep">Better financial outcomes, together.</h3><p className="mt-4 text-base leading-8 text-muted">To provide reliable, efficient, ethical and client-focused professional services that enhance financial accountability, promote regulatory compliance and strengthen the business performance of our clients.</p></div>
      </div>
    </section>
    <section className="border-y border-line bg-parchment" aria-labelledby="values-heading"><div className="site-container section-space">
      <p className="eyebrow">What guides us</p><h2 id="values-heading" className="section-heading mt-4">Standards we live by.</h2>
      <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{values.map(([title,text],i) => <div key={title} className="border-t border-line pt-5"><span className="font-serif text-base text-muted">0{i+1}</span><h3 className="mt-3 font-serif text-2xl text-burgundy-deep">{title}</h3><p className="mt-3 text-sm leading-7 text-muted">{text}</p></div>)}</div>
    </div></section>
    <TeamProfiles />
    <section className="site-container border-t border-line py-10"><h2 className="font-serif text-2xl text-burgundy-deep">Supporting your wider investment journey.</h2><p className="mt-3 max-w-3xl text-base leading-7 text-muted">Beyond our traditional financial services, our property gallery connects prospective buyers with selected residential, commercial and investment opportunities.</p><Link href="/properties" className="editorial-link mt-3">Explore property opportunities <ArrowUpRight aria-hidden="true" /></Link></section>
    <ConsultationCta />
  </>;
}
