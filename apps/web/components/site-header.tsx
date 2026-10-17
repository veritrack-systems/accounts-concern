import Link from "next/link";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/mobile-nav";
import { primaryNav } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="relative border-b border-midnight/10 bg-sand">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5">
        <Logo />
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
          {primaryNav.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm font-semibold text-midnight hover:text-clay">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-4 lg:flex">
          <Link href="/login" className="text-sm font-semibold text-midnight hover:text-clay">
            Client login
          </Link>
          <Link href="/book" className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 text-sm font-semibold text-midnight hover:bg-[#c9921d]">
            Book
          </Link>
        </div>
        <MobileNav />
      </div>
    </header>
  );
}
