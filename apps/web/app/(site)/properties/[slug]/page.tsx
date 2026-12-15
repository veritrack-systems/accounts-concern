import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BedDouble,
  Check,
  ChevronRight,
  Images,
  MapPin,
  MessageCircle,
  Phone,
  Tag,
} from "lucide-react";
import { firm, whatsappUrl } from "@/config/firm";
import {
  formatUsd,
  listingPhotos,
  propertyListings,
  type PropertyListing,
} from "@/config/properties";
import { PropertyGallery } from "@/components/property-gallery";
import { RelatedProperties } from "@/components/related-properties";
import { Button } from "@/components/ui/button";
import { siteUrl } from "@/lib/site";

type PropertyPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return propertyListings.map((listing) => ({ slug: listing.slug }));
}

function findListing(slug: string): PropertyListing | undefined {
  return propertyListings.find((listing) => listing.slug === slug);
}

export async function generateMetadata({ params }: PropertyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const listing = findListing(slug);
  if (!listing) return {};

  const title = `${listing.title}, ${listing.location}`;
  return {
    title,
    description: listing.description,
    alternates: { canonical: `/properties/${listing.slug}` },
    openGraph: {
      type: "website",
      title,
      description: listing.description,
      url: `/properties/${listing.slug}`,
      images: [{ url: listing.image.src, alt: listing.image.alt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: listing.description,
      images: [listing.image.src],
    },
  };
}

export default async function PropertyPage({ params }: PropertyPageProps) {
  const { slug } = await params;
  const listing = findListing(slug);
  if (!listing) notFound();

  const photos = listingPhotos(listing);
  const related = propertyListings.filter((entry) => entry.slug !== listing.slug);
  const nonce = (await headers()).get("x-nonce") ?? "";
  const origin = siteUrl();
  const url = `${origin}/properties/${listing.slug}`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "RealEstateListing",
      name: `${listing.title}, ${listing.location}`,
      description: listing.description,
      url,
      image: photos.map((photo) => `${origin}${photo.src}`),
      about: {
        "@type": "SingleFamilyResidence",
        numberOfRooms: listing.bedrooms,
        address: {
          "@type": "PostalAddress",
          addressLocality: listing.location,
          addressCountry: "GH",
        },
      },
      offers: {
        "@type": "Offer",
        price: listing.priceUsd,
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: `${origin}/contact?property=${encodeURIComponent(listing.slug)}`,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Property opportunities", item: `${origin}/properties` },
        { "@type": "ListItem", position: 2, name: listing.title, item: url },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />

      <nav className="site-container property-breadcrumb" aria-label="Breadcrumb">
        <Link href="/properties" className="editorial-link">
          <ArrowLeft aria-hidden="true" />
          All properties
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{listing.code}</span>
      </nav>

      <article className="site-container property-detail">
        <header className="property-detail-head">
          <div>
            <p className="eyebrow">
              {listing.category} <span aria-hidden="true">·</span> Ref {listing.code}
            </p>
            <h1 className="property-detail-title">{listing.title}</h1>
            <p className="property-detail-location">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              {listing.location}
            </p>
          </div>
          <div className="property-detail-price">
            <span>Asking price</span>
            <strong>{formatUsd(listing.priceUsd)}</strong>
          </div>
        </header>

        <div className="property-detail-layout">
          <div className="property-detail-gallery">
            <PropertyGallery photos={photos} title={`${listing.title}, ${listing.location}`} />
          </div>

          <aside className="property-detail-panel" aria-label="Property details">
            <dl className="property-facts">
              <div>
                <BedDouble aria-hidden="true" />
                <dt>Bedrooms</dt>
                <dd>{listing.bedrooms}</dd>
              </div>
              <div>
                <Images aria-hidden="true" />
                <dt>Photos</dt>
                <dd>{photos.length}</dd>
              </div>
              <div>
                <Tag aria-hidden="true" />
                <dt>Reference</dt>
                <dd>{listing.code}</dd>
              </div>
              <div>
                <MapPin aria-hidden="true" />
                <dt>Location</dt>
                <dd>{listing.location}</dd>
              </div>
            </dl>

            <p className="property-detail-description">{listing.description}</p>

            {listing.features.length > 0 ? (
              <section className="property-features" aria-labelledby="property-features-heading">
                <h2 id="property-features-heading">Highlights</h2>
                <ul>
                  {listing.features.map((feature) => (
                    <li key={feature}>
                      <Check aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="property-enquire" aria-labelledby="property-enquire-heading">
              <p className="eyebrow">Arrange a viewing</p>
              <h2 id="property-enquire-heading">Enquire about this property</h2>
              <p>
                Tell us when you would like to view the property and any questions you have. Our team will
                confirm availability and the next steps.
              </p>
              <Button
                href={`/contact?property=${encodeURIComponent(listing.slug)}`}
                variant="secondary"
                className="mt-5 w-full justify-between"
              >
                Send an enquiry
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Button>
              <div className="property-enquire-links">
                <a href={`tel:${firm.phoneE164}`}>
                  <Phone aria-hidden="true" />
                  {firm.phone}
                </a>
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle aria-hidden="true" />
                  WhatsApp
                </a>
              </div>
            </section>
          </aside>
        </div>
      </article>

      <RelatedProperties listings={related} />

      <div className="site-container property-detail-back">
        <Link href="/properties" className="editorial-link">
          <ArrowLeft aria-hidden="true" />
          Back to all property opportunities
        </Link>
        <Link href="/contact" className="editorial-link">
          Ask about a property we have not listed
          <ChevronRight aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
