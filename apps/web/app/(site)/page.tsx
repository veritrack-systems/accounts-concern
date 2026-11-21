import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ShieldCheck, Scale, LockKeyhole, MapPin } from "lucide-react";
import { firm } from "@/config/firm";
import { Button } from "@/components/ui/button";
import { ServiceCards } from "@/components/service-cards";
import { ConsultationCta } from "@/components/consultation-cta";
import { formatInsightDate, getInsights } from "@/lib/insights";

const clients = ["Individuals", "SMEs & start-ups", "Corporates", "NGOs & donor-funded projects"];
const principles = [
  { icon: ShieldCheck, title: "Clarity you can rely on.", text: "Accurate records, meaningful financial reports and practical advice that help you make better decisions." },
  { icon: Scale, title: "Integrity at every step.", text: "Independent judgement, objectivity and work guided by applicable professional standards." },
  { icon: LockKeyhole, title: "A relationship built on trust.", text: "Confidentiality, accountability and support that starts with understanding your business." },
];

export default function HomePage() {
  const insights = getInsights().slice(0, 3);
  return <>
    <section className="home-hero">
      <div className="site-container hero-layout">
        <div>
          <p className="eyebrow flex items-center gap-3"><span className="h-px w-6 bg-brass" /> Financial expertise. Personal attention.</p>
          <h1 className="hero-title">Good numbers.<br /><em>Sound decisions.</em></h1>
          <p className="hero-description">Accounting, audit, tax and advisory that bring clarity to your finances—and confidence to your next move. Thoughtful, practical support for every stage of your journey.</p>
          <div className="hero-actions"><Button href="/book">Book a consultation <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
            <Link href="/services" className="editorial-link">Explore our services <ArrowRight aria-hidden="true" /></Link></div>
          <p className="hero-note"><MapPin className="size-3.5 text-burgundy" aria-hidden="true" /> Based in {firm.address.locality}, {firm.address.country}. Working with you.</p>
        </div>
        <figure className="hero-visual">
          <div className="hero-photo-frame">
          <Image
            src="/images/financial-consultation.webp"
            alt="Business professionals reviewing reports and charts together at a table."
            width={1200}
            height={1120}
            sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1304px) 45vw, 550px"
            className="hero-photo"
            priority
          />
          </div>
          <figcaption className="hero-photo-caption">
            <p>Clear advice.<br /><em>A confident way forward.</em></p>
            <span>Accounting, audit, tax & advisory</span>
          </figcaption>
        </figure>
      </div>
    </section>
    <section className="client-strip" aria-label="Who we work with"><div className="site-container client-strip-inner">
      <p className="eyebrow">For every ambition.<br className="hidden md:block" /> At every stage.</p>
      <ul>{clients.map(client => <li key={client}>{client}</li>)}</ul>
    </div></section>
    <section className="site-container section-space" aria-labelledby="services-heading">
      <div className="section-intro"><div><p className="eyebrow">Our expertise</p><h2 id="services-heading" className="section-heading">The right support.<br /><em>A stronger foundation.</em></h2></div>
        <Link href="/services" className="editorial-link">View all services <ArrowRight aria-hidden="true" /></Link></div>
      <ServiceCards />
    </section>
    <section className="principles-section" aria-labelledby="principles-heading"><div className="site-container section-space principles-layout">
      <div><p className="eyebrow">The way we work</p><h2 id="principles-heading" className="section-heading mt-4">Your business matters.<br /><em>So does our commitment.</em></h2>
        <p className="principles-copy">Behind every financial statement is a business, a purpose and people who depend on it. We combine technical expertise with a practical understanding of your goals.</p>
        <Link href="/about" className="editorial-link mt-5">Get to know us <ArrowRight aria-hidden="true" /></Link></div>
      <div className="principle-list">{principles.map(({ icon: Icon, title, text }) => <div key={title} className="principle-item"><Icon aria-hidden="true" /><div><h3>{title}</h3><p>{text}</p></div></div>)}</div>
    </div></section>
    <section className="site-container section-space" aria-labelledby="insights-heading">
      <div className="section-intro"><div><p className="eyebrow">Ideas & guidance</p><h2 id="insights-heading" className="section-heading">A little insight.<br /><em>A better perspective.</em></h2></div>
        <Link href="/insights" className="editorial-link">Visit our insights <ArrowRight aria-hidden="true" /></Link></div>
      <div className="insight-grid">{insights.map(insight => <article key={insight.slug} className="insight-card">
        <span className="eyebrow text-muted">{formatInsightDate(insight.date)} · {insight.minutes} min read</span>
        <h3><Link href={`/insights/${insight.slug}`}>{insight.title}</Link></h3><p>{insight.description}</p>
        <Link href={`/insights/${insight.slug}`} className="editorial-link mt-3">Read the insight <ArrowRight aria-hidden="true" /></Link>
      </article>)}</div>
    </section>
    <section className="border-t border-line" aria-labelledby="property-heading"><div className="site-container flex flex-col justify-between gap-5 py-9 md:flex-row md:items-center">
      <div><p className="eyebrow">Beyond the balance sheet</p><h2 id="property-heading" className="mt-2 font-serif text-2xl text-burgundy-deep">Explore property opportunities.</h2><p className="mt-2 text-base leading-relaxed text-muted">Residential, commercial and investment property enquiries.</p></div>
      <Link href="/properties" className="editorial-link">Explore our property gallery <ArrowUpRight aria-hidden="true" /></Link>
    </div></section>
    <ConsultationCta />
  </>;
}
