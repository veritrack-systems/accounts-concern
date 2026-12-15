import { firm, contactLines } from "@/config/firm";
import { postOfficeBoxNumber, siteUrl } from "@/lib/site";

export function FirmJsonLd({ nonce }: { nonce: string }) {
  const origin = siteUrl();
  const data = {
    "@context": "https://schema.org",
    "@type": ["AccountingService", "LocalBusiness"],
    name: firm.name,
    description: "Accounting, bookkeeping, taxation, audit and business advisory in Ghana.",
    url: origin,
    email: firm.email,
    telephone: firm.phoneE164,
    contactPoint: [
      ...contactLines.map(line => ({
        "@type": "ContactPoint", telephone: line.phoneE164, contactType: "customer service", email: firm.email,
      })),
      { "@type": "ContactPoint", email: firm.supportEmail, contactType: "customer support" },
    ],
    image: `${origin}/opengraph-image`,
    address: {
      "@type": "PostalAddress",
      streetAddress: firm.address.street,
      addressLocality: firm.address.locality,
      addressRegion: firm.address.region,
      postOfficeBoxNumber: postOfficeBoxNumber(firm.address.postalAddress),
      addressCountry: firm.address.countryCode,
    },
    areaServed: { "@type": "Country", name: firm.address.country },
    currenciesAccepted: "GHS",
  };

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
