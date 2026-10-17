import { CookieBanner } from "@/components/cookie-banner";
import { KenteBand } from "@/components/kente-band";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <KenteBand />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter />
      <CookieBanner />
    </>
  );
}
