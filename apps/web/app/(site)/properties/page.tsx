import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PropertyCard } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import { listingPhotos, propertyListings } from "@/config/properties";

export const metadata: Metadata = {
  title: "Property opportunities",
  description:
    "Explore residential, commercial and investment property opportunities in Accra, with photographs, locations and asking prices, and enquire with our team.",
  alternates: { canonical: "/properties" },
};

export default function PropertiesPage() {
  const featured = propertyListings[0];
  const featuredPhotos = featured ? listingPhotos(featured).length : 0;

  return (
    <>
      <PageHeader
        eyebrow="Investment in properties"
        title="Property opportunities"
        lede="Explore residential, commercial and investment properties in and around Accra, or tell us what you’re looking for."
      />

      <section className="site-container section-space" aria-label="Property listings">
        {propertyListings.length ? (
          <>
            <div className="property-index-intro">
              <div>
                <p className="eyebrow">Current opportunities</p>
                <h2 className="section-heading">Houses now available in Accra</h2>
                <p>
                  Every listing shows the asking price, location and photographs supplied to us. Enquire to
                  confirm availability and arrange a viewing.
                </p>
              </div>
              <dl className="property-index-stats">
                <div>
                  <dt>Listings</dt>
                  <dd>{propertyListings.length}</dd>
                </div>
                <div>
                  <dt>Photos of the Weija house</dt>
                  <dd>{featuredPhotos}</dd>
                </div>
                <div>
                  <dt>Prices quoted</dt>
                  <dd>USD</dd>
                </div>
              </dl>
            </div>

            <ul className="property-grid">
              {propertyListings.map((listing, index) => (
                <li key={listing.slug} className={index === 0 ? "property-grid-featured" : undefined}>
                  <PropertyCard listing={listing} featured={index === 0} />
                </li>
              ))}
            </ul>

            <p className="property-index-note">
              Asking prices are quoted in US dollars as supplied by the property owners. Availability,
              measurements and terms are confirmed on enquiry.
            </p>

            <div className="property-assist">
              <div>
                <p className="eyebrow">Looking for something else</p>
                <h2 className="section-heading">Land, stores, warehouses and completed buildings</h2>
                <p>
                  We also handle residential and commercial land, stores, warehouses and partly completed
                  buildings at other locations. Tell us what you need and we will help you find it.
                </p>
              </div>
              <Button href="/contact" className="shrink-0">
                Tell us what you need
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </>
        ) : (
          <div className="mx-auto max-w-2xl border border-line bg-white px-6 py-10 text-center sm:px-12">
            <h2 className="font-serif text-3xl text-burgundy-deep">No properties are listed at the moment</h2>
            <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted">
              Tell us what kind of property you’re looking for and where you’d like to find it.
            </p>
            <Button href="/contact" className="mt-7">
              Enquire about a property <ArrowUpRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
