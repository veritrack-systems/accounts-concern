import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { propertyListings } from "@/config/properties";

export const metadata: Metadata = {
  title: "Property opportunities",
  description: "Explore residential, commercial and investment property opportunities and enquire with our team.",
  alternates: { canonical: "/properties" },
};

export default function PropertiesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Investment in properties"
        title="Property opportunities"
        lede="Explore residential, commercial and investment properties, or tell us what you’re looking for."
      />
      <section className="site-container section-space" aria-label="Property listings">
        {propertyListings.length ? (
          <ul className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {propertyListings.map((listing) => (
              <li key={listing.slug} className="flex flex-col border border-line bg-white">
                <div className="relative aspect-[4/3] overflow-hidden bg-parchment">
                  <Image
                    src={listing.image.src}
                    alt={listing.image.alt}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col items-start p-6">
                  <p className="text-sm font-semibold text-burgundy">{listing.category}</p>
                  <h2 className="mt-2 font-serif text-2xl text-burgundy-deep">{listing.title}</h2>
                  <p className="mt-1 text-sm font-semibold text-muted">{listing.location}</p>
                  <p className="mb-6 mt-4 leading-relaxed text-muted">{listing.description}</p>
                  <Button
                    href={`/contact?property=${encodeURIComponent(listing.slug)}`}
                    variant="outline"
                    className="mt-auto"
                  >
                    Enquire<span className="sr-only"> about {listing.title}</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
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
