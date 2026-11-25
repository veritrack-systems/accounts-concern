import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Check, MapPin, ShieldCheck, Scale, LockKeyhole, Building2, MessageCircle, Plus } from "lucide-react";
import { firm, partners, whatsappUrl } from "@/config/firm";
import { Button } from "@/components/ui/button";
import { ServiceCards } from "@/components/service-cards";
import { ConsultationCta } from "@/components/consultation-cta";
import { formatInsightDate, getInsights } from "@/lib/insights";

const clients = ["Individuals", "SMEs & start-ups", "Corporate organisations", "NGOs & institutions"];
const principles = [
  { icon: ShieldCheck, title: "Clarity you can rely on", text: "Accurate records, meaningful reports and practical advice to help you make informed decisions." },
  { icon: Scale, title: "Integrity in everything we do", text: "Independent judgement and professional standards, with accountability at every step." },
  { icon: LockKeyhole, title: "A relationship built on trust", text: "Personal attention and care for the financial and business information you entrust to us." },
];
const steps = [
  { title: "Let’s understand your business.", text: "Tell us about your goals, your challenges and the support you need." },
  { title: "Find the right way forward.", text: "We discuss a practical scope of work and agree the next steps together." },
  { title: "Build with greater confidence.", text: "Get professional support for your records, compliance and business decisions." },
];
const questions = [
  { question: "What services can you help me with?", answer: "We provide accounting, bookkeeping, taxation, internal audit outsourcing, external audit and business advisory. Explore our service pages for the full scope, or talk to us about the support your business needs." },
  { question: "Do you work with small businesses and start-ups?", answer: "Yes. We support individuals, entrepreneurs, start-ups, small and medium-sized enterprises, corporate organisations, NGOs and other institutions. We discuss your circumstances and agree the services that fit your needs." },
  { question: "How do I arrange a consultation?", answer: "Use our consultation request form to share your details, preferred date and topic. Our team will contact you to agree a time. You can also call or send us a message on WhatsApp." },
  { question: "Where can I find your office?", answer: `Our office is at ${firm.address.street}, ${firm.address.locality}, ${firm.address.country}. Visit our contact page for directions and the firm’s phone numbers.` },
];

export default function HomePage() {
  const insights = getInsights().slice(0, 3);
  return <>
    <section className="home-hero">
      <div className="site-container hero-layout">
        <div className="hero-copy">
          <p className="hero-eyebrow"><span aria-hidden="true" /> Your partner in financial clarity</p>
          <h1 className="hero-title">Confidence in<br /><em>every number.</em></h1>
          <p className="hero-description">Your business deserves a clear financial picture. We bring the accounting, audit, tax and advisory expertise that helps you move forward with confidence.</p>
          <div className="hero-actions">
            <Button href="/book">Let’s talk about your business <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
            <Link href="/services" className="editorial-link">Explore our services <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="hero-assurances"><span><Check aria-hidden="true" /> Practical expertise</span><span><Check aria-hidden="true" /> Personal attention</span></div>
        </div>
        <figure className="hero-visual">
          <div className="hero-photo-frame">
            <Image src="/images/financial-consultation.webp" alt="Business professionals reviewing financial reports and charts together." width={1200} height={1120} sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1304px) 44vw, 550px" className="hero-photo" priority />
            <div className="hero-location"><MapPin aria-hidden="true" /><span>Rooted in {firm.address.country}.<br />Invested in your growth.</span></div>
          </div>
          <figcaption className="hero-photo-caption"><div><span>Beyond the balance sheet</span><p>Your ambition.<br /><em>Our professional concern.</em></p></div><ArrowUpRight aria-hidden="true" /></figcaption>
          <span className="hero-corner" aria-hidden="true" />
        </figure>
      </div>
    </section>

    <section className="client-strip" aria-label="Who we work with"><div className="site-container client-strip-inner">
      <p className="eyebrow">Expertise for every<br /> stage of your journey</p>
      <ul>{clients.map(client => <li key={client}><span aria-hidden="true" />{client}</li>)}</ul>
    </div></section>

    <section className="site-container section-space" aria-labelledby="services-heading">
      <div className="section-intro"><div><p className="eyebrow">01 / Our expertise</p><h2 id="services-heading" className="section-heading">A solid foundation.<br /><em>A world of possibilities.</em></h2></div>
        <div className="section-intro-aside"><p>From your everyday records to your next big decision, we’re here to help.</p><Link href="/services" className="editorial-link">Discover our services <ArrowRight aria-hidden="true" /></Link></div>
      </div>
      <ServiceCards compact />
    </section>

    <section className="principles-section" aria-labelledby="principles-heading"><div className="site-container section-space principles-layout">
      <div><p className="eyebrow">02 / Why choose us</p><h2 id="principles-heading" className="section-heading mt-4">More than numbers.<br /><em>A partner in your progress.</em></h2>
        <p className="principles-copy">Behind every financial statement is a business, a purpose and people who depend on it. At {firm.name}, we take the time to understand yours.</p>
        <p className="principles-copy">We combine professional knowledge with practical business understanding to help you meet your obligations, strengthen your operations and plan for what’s next.</p>
        <Link href="/about" className="editorial-link mt-5">Get to know our firm <ArrowRight aria-hidden="true" /></Link>
      </div>
      <div className="principle-list">{principles.map(({ icon: Icon, title, text }) => <div key={title} className="principle-item"><span className="principle-icon"><Icon aria-hidden="true" /></span><div><h3>{title}</h3><p>{text}</p></div></div>)}</div>
    </div></section>

    <section className="site-container section-space" aria-labelledby="home-team-heading">
      <div className="section-intro"><div><p className="eyebrow">03 / Meet your partners</p><h2 id="home-team-heading" className="section-heading">Expertise you can trust.<br /><em>People you can talk to.</em></h2></div><Link href="/about#team" className="editorial-link">Meet our team <ArrowRight aria-hidden="true" /></Link></div>
      {firm.approval.partnerPublicationConsent && <div className="home-team-grid">{partners.map(partner => <article className="home-partner" key={partner.fullName}>
        <div className="home-partner-photo">{partner.photo && firm.approval.headshotIdentityConfirmed ? <Image src={partner.photo} alt={partner.fullName} width={360} height={460} sizes="(max-width: 420px) 110px, (max-width: 767px) 150px, 180px" /> : <span className="team-initials">{partner.initials}</span>}</div>
        <div className="home-partner-copy"><p className="eyebrow">{partner.title}</p><h3>{partner.fullName}</h3><p>{partner.specialisms}</p><Link className="editorial-link" href="/about#team">Meet your partner <ArrowUpRight aria-hidden="true" /></Link></div>
      </article>)}</div>}
    </section>

    <section className="process-section" aria-labelledby="process-heading"><div className="site-container section-space">
      <div className="section-intro"><div><p className="eyebrow">A simple way to get started</p><h2 id="process-heading" className="section-heading">Good advice begins<br /><em>with a conversation.</em></h2></div><Button href="/book">Book a consultation <ArrowUpRight className="size-4" aria-hidden="true" /></Button></div>
      <ol className="process-grid">{steps.map((step, i) => <li key={step.title}><span className="process-number">0{i + 1}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
    </div></section>

    <section className="site-container section-space" aria-labelledby="insights-heading">
      <div className="section-intro"><div><p className="eyebrow">04 / Insights & resources</p><h2 id="insights-heading" className="section-heading">A little insight.<br /><em>A better perspective.</em></h2></div><Link href="/insights" className="editorial-link">Explore our insights <ArrowRight aria-hidden="true" /></Link></div>
      <div className="insight-grid">{insights.map((insight, i) => <article key={insight.slug} className="insight-card home-insight-card">
        <div className={`insight-cover insight-cover-${i}`} aria-hidden="true"><span>{["THE MONTHLY REVIEW", "YOUR YEAR-END GUIDE", "A CLEARER PICTURE"][i]}</span><span className="insight-cover-type">{["Keep things\nin balance.", "Close well.\nStart strong.", "Small steps.\nSound records."][i]}</span><ArrowUpRight /></div>
        <div className="insight-copy"><span className="eyebrow text-muted">{formatInsightDate(insight.date)} · {insight.minutes} min read</span><h3><Link href={`/insights/${insight.slug}`}>{insight.title}</Link></h3><p>{insight.description}</p><Link href={`/insights/${insight.slug}`} className="editorial-link mt-3">Read the insight <ArrowRight aria-hidden="true" /></Link></div>
      </article>)}</div>
      <Link href="/tax-calendar" className="tax-calendar-link"><span>Planning your next deadline? <strong>Explore our Ghana tax calendar.</strong></span><ArrowUpRight aria-hidden="true" /></Link>
    </section>

    <section className="property-section" aria-labelledby="property-heading"><div className="site-container property-inner">
      <div className="property-symbol" aria-hidden="true"><Building2 strokeWidth={1} /></div><div><p className="eyebrow">Beyond financial services</p><h2 id="property-heading" className="section-heading">Your next investment.<br /><em>A new opportunity.</em></h2><p>Explore residential, commercial and investment property opportunities, with support for your acquisition journey.</p></div><Link href="/properties" className="editorial-link">Explore property opportunities <ArrowUpRight aria-hidden="true" /></Link>
    </div></section>

    <section className="site-container section-space faq-layout" aria-labelledby="faq-heading">
      <div><p className="eyebrow">A little more clarity</p><h2 id="faq-heading" className="section-heading mt-4">A few questions,<br /><em>answered.</em></h2><p className="faq-intro">Have something else on your mind?<br />We’re just a conversation away.</p><a href={whatsappUrl} className="editorial-link" target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> Chat with us on WhatsApp <ArrowUpRight aria-hidden="true" /></a></div>
      <div className="faq-list">{questions.map(item => <details key={item.question}><summary>{item.question}<Plus aria-hidden="true" /></summary><p>{item.answer}</p></details>)}</div>
    </section>
    <ConsultationCta />
  </>;
}
