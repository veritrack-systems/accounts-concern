import Link from "next/link";
import { ArrowRight, BookOpen, Calculator, Landmark, ScanLine, ShieldCheck, TrendingUp } from "lucide-react";
import { services } from "@/lib/services";
const icons = [Calculator, BookOpen, Landmark, ScanLine, ShieldCheck, TrendingUp];
export function ServiceCards({ headingLevel = 3, compact = false }: { headingLevel?: 2 | 3; compact?: boolean }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return <div className="service-grid">{services.map((service, i) => {
    const Icon = icons[i];
    return <article key={service.slug} className="service-card">
      <div className="service-card-top"><Icon aria-hidden="true" /><span className="service-number">{String(i + 1).padStart(2, "0")}</span></div>
      <Heading><Link href={`/services/${service.slug}`}>{service.title}</Link></Heading>
      <p>{service.short}</p>
      <Link className="editorial-link" href={`/services/${service.slug}`}>{compact ? <>Explore service<span className="sr-only">: {service.title}</span></> : service.cta} <ArrowRight className="shrink-0" aria-hidden="true" /></Link>
    </article>;
  })}</div>;
}
