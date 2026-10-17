import Link from "next/link";
import { KenteBand } from "@/components/kente-band";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <KenteBand />
      <main id="main" tabIndex={-1} className="outline-none">
        <div className="mx-auto w-full max-w-6xl px-5 py-20">
          <p className="text-sm font-semibold tracking-[0.16em] text-clay uppercase">404</p>
          <h1 className="mt-3 font-serif text-4xl text-midnight md:text-5xl">That page is not on this site.</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            The address may be mistyped, or the page may have moved. The practice pages are linked below.
          </p>
          <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-semibold text-midnight">
            Back to the home page
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
