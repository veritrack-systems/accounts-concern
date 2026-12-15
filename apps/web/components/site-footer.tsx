import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { firm, contactLines, whatsappUrl } from "@/config/firm";
import { Logo } from "@/components/logo";
import { primaryNav } from "@/lib/site";

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-container footer-grid">
      <div><Logo tone="light" /><p className="mt-6 max-w-xs">{firm.promise}</p><p className="mt-4 max-w-xs">Professional financial services for individuals, businesses and organisations across Ghana.</p></div>
      <nav aria-label="Footer"><h2 className="footer-title">Explore</h2><ul>
        {primaryNav.map(item => <li key={item.href}><Link href={item.href}>{item.label}</Link></li>)}
        <li><Link href="/login">Client login</Link></li>
      </ul></nav>
      <div><h2 className="footer-title">Let’s talk</h2><address className="mt-5 not-italic">
        <span className="block">{firm.address.street}</span>
        <span className="mt-3 block">{firm.address.postalAddress}</span>
        {contactLines.map(line => <a key={line.label} className="mt-3 block" href={`tel:${line.phoneE164}`}>{line.phone} <span className="text-xs">· {line.label}</span></a>)}
        <a className="mt-3 block" href={`mailto:${firm.email}`}>{firm.email} <span className="text-xs">· Enquiries</span></a>
        <a className="mt-2 block" href={`mailto:${firm.consultationsEmail}`}>{firm.consultationsEmail} <span className="text-xs">· Consultations</span></a>
        <a className="mt-2 block" href={`mailto:${firm.supportEmail}`}>{firm.supportEmail} <span className="text-xs">· Help</span></a>
        <a className="mt-4 inline-flex items-center gap-2" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Chat on WhatsApp <ArrowUpRight className="size-3" aria-hidden="true" /></a>
      </address></div>
    </div>
    <div className="site-container footer-bottom">
      <p>© {new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Africa/Accra" }).format(new Date())} {firm.name}. All rights reserved.</p>
      <p>Integrity. Professionalism. Accountability.</p>
      <ul className="flex gap-5"><li><Link href="/privacy">Privacy</Link></li><li><Link href="/terms">Terms</Link></li><li><Link href="/cookies">Cookies</Link></li></ul>
    </div>
  </footer>;
}
