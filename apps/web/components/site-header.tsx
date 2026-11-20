import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/mobile-nav";
import { PrimaryNav } from "@/components/primary-nav";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-container header-inner">
        <Logo />
        <PrimaryNav />
        <Button href="/book" className="header-book shrink-0">Book a consultation <ArrowUpRight className="size-4" aria-hidden="true" /></Button>
        <MobileNav />
      </div>
    </header>
  );
}
