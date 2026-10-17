import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Cookies",
  description: "What this website stores in your browser.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Cookies"
        title="Cookie notice"
        lede="This site does not use analytics, advertising, or third-party tracking cookies."
      />
      <div className="mx-auto w-full max-w-3xl space-y-8 px-5 py-14 text-base leading-relaxed text-muted">
        <section aria-labelledby="store-heading">
          <h2 id="store-heading" className="font-serif text-3xl text-midnight">What is stored</h2>
          <p className="mt-3">
            If you acknowledge the banner, the browser keeps that choice in local storage under the key used by this site. That is so the banner does not return on every page. It is not sent to the practice with your enquiry.
          </p>
        </section>
        <section aria-labelledby="session-heading">
          <h2 id="session-heading" className="font-serif text-3xl text-midnight">What is not stored</h2>
          <p className="mt-3">
            There is no client login yet, so there is no session cookie for a portal. The contact form does not set a cookie. When the portal opens, sign-in will use an HttpOnly session cookie, described in that release&apos;s notice.
          </p>
        </section>
        <section aria-labelledby="control-heading">
          <h2 id="control-heading" className="font-serif text-3xl text-midnight">Your control</h2>
          <p className="mt-3">
            You can clear local storage for this site in your browser settings. The banner will show again. Blocking storage does not stop you reading the pages or sending a form.
          </p>
        </section>
      </div>
    </>
  );
}
