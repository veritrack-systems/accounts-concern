import { firm } from "@/config/firm";
import { siteUrl } from "@/lib/site";

export function FirmJsonLd({ nonce }: { nonce: string }) {
  const origin = siteUrl();
  const data = {
    "@context": "https://schema.org",
    "@type": ["AccountingService", "LocalBusiness"],
    name: firm.name,
    description: "Accounting, tax, payroll and advisory practice in Ghana.",
    url: origin,
    email: firm.email,
    telephone: firm.phoneE164,
    image: `${origin}/opengraph-image`,
    address: {
      "@type": "PostalAddress",
      streetAddress: firm.address.street,
      addressLocality: firm.address.locality,
      addressRegion: firm.address.region,
      postalCode: firm.address.postalCode,
      addressCountry: firm.address.countryCode,
    },
    areaServed: { "@type": "Country", name: firm.address.country },
    openingHours: firm.openingHours,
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
