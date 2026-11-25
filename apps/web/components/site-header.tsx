import { ArrowUpRight, MapPin, Phone, MessageCircle } from "lucide-react";
import { firm, whatsappUrl } from "@/config/firm";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/mobile-nav";
import { PrimaryNav } from "@/components/primary-nav";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-contact-bar"><div className="site-container header-contact-inner"><p><MapPin aria-hidden="true" /> Professional expertise. Proudly based in {firm.address.locality}, {firm.address.country}.</p><div><a href={`tel:${firm.phoneE164}`}><Phone aria-hidden="true" />{firm.phone}</a><a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />Let’s connect <ArrowUpRight aria-hidden="true" /></a></div></div></div>
      <div className="site-container header-inner">
        <Logo />
        <PrimaryNav />
        <Button href="/book" className="header-book shrink-0">Book a consultation <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
        <MobileNav />
      </div>
    </header>
  );
}
