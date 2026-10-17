import type { Metadata } from "next";
import { headers } from "next/headers";
import { firm } from "@/config/firm";
import { ContactForm } from "@/components/contact-form";
import { PageHeader } from "@/components/page-header";
import { formatAddress } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Write to the practice about an engagement, a filing, or a question.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const nonce = (await headers()).get("x-nonce") ?? "";

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Write to the practice."
        lede="Use this form for a new enquiry. If you already have a file, use the address on your engagement letter so it reaches the manager."
      />
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ContactForm nonce={nonce} />
        </div>
        <aside className="lg:col-span-5">
          <h2 className="font-serif text-2xl text-midnight">Office</h2>
          <address className="mt-4 space-y-1 text-base not-italic leading-relaxed text-muted">
            {formatAddress().map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
          <p className="mt-4 text-base text-midnight">
            <a className="font-semibold text-clay underline underline-offset-4" href={`tel:${firm.phoneE164}`}>
              {firm.phone}
            </a>
          </p>
          <p className="mt-2 text-base">
            <a className="font-semibold text-clay underline underline-offset-4" href={`mailto:${firm.email}`}>
              {firm.email}
            </a>
          </p>
          <p className="mt-4 text-sm leading-relaxed text-muted">{firm.openingHoursLabel}</p>
        </aside>
      </div>
    </>
  );
}
