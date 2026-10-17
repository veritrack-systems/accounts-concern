import Link from "next/link";
import { firm } from "@/config/firm";
import { Logo } from "@/components/logo";
import { formatAddress, primaryNav } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="bg-midnight text-sand">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <Logo tone="light" />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-sand">
            Accounting, tax, payroll and advisory for Ghanaian businesses. The client portal opens in a later release.
          </p>
        </div>
        <nav className="md:col-span-3" aria-label="Footer">
          <h2 className="font-serif text-lg text-gold">On this site</h2>
          <ul className="mt-4 space-y-2">
            {primaryNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-sm text-sand hover:text-gold">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/book" className="text-sm text-sand hover:text-gold">
                Book a consultation
              </Link>
            </li>
          </ul>
        </nav>
        <div className="md:col-span-4">
          <h2 className="font-serif text-lg text-gold">Practice</h2>
          <address className="mt-4 space-y-2 text-sm not-italic leading-relaxed text-sand">
            {formatAddress().map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
            <a className="mt-3 block hover:text-gold" href={`tel:${firm.phoneE164}`}>
              {firm.phone}
            </a>
            <a className="block hover:text-gold" href={`mailto:${firm.email}`}>
              {firm.email}
            </a>
            <span className="block pt-2">{firm.openingHoursLabel}</span>
          </address>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-5 text-sm text-sand md:flex-row md:items-center md:justify-between">
          <p>Personal data is handled under the Data Protection Act, 2012 (Act 843).</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            <li>
              <Link href="/privacy" className="hover:text-gold">
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-gold">
                Terms
              </Link>
            </li>
            <li>
              <Link href="/cookies" className="hover:text-gold">
                Cookies
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
