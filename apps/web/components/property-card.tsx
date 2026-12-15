import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, BedDouble, Images, MapPin } from "lucide-react";
import { formatUsd, listingPhotos, type PropertyListing } from "@/config/properties";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PropertyCardProps = {
  listing: PropertyListing;
  featured?: boolean;
  className?: string;
};

export function PropertyCard({ listing, featured = false, className }: PropertyCardProps) {
  const photos = listingPhotos(listing);
  const href = `/properties/${listing.slug}`;

  return (
    <article className={cn("property-card", featured && "property-card-feature", className)}>
      <Link href={href} className="property-card-link">
        <div className="property-card-media">
          <Image
            src={listing.image.src}
            alt={listing.image.alt}
            fill
            priority={featured}
            sizes={
              featured
                ? "(min-width: 1024px) 640px, (min-width: 640px) 90vw, 100vw"
                : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            }
            className="object-cover"
          />
          <span className="property-card-code">{listing.code}</span>
          <span className="property-card-price">{formatUsd(listing.priceUsd)}</span>
          {photos.length > 1 ? (
            <span className="property-card-photos">
              <Images className="size-3.5" aria-hidden="true" />
              {photos.length} photos
            </span>
          ) : null}
        </div>
        <div className="property-card-body">
          <p className="eyebrow text-[10px]">{listing.category}</p>
          <h3 className="property-card-title">{listing.title}</h3>
          <p className="property-card-location">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            {listing.location}
          </p>
          <p className="property-card-description">{listing.description}</p>
          <p className="property-card-meta">
            <BedDouble className="size-4" aria-hidden="true" />
            {listing.bedrooms} bedroom{listing.bedrooms === 1 ? "" : "s"}
            <span aria-hidden="true">·</span>
            Ref {listing.code}
          </p>
        </div>
      </Link>
      <div className="property-card-actions">
        <Button
          href={`/contact?property=${encodeURIComponent(listing.slug)}`}
          variant="outline"
          className="min-h-11 px-4 text-xs"
        >
          Enquire<span className="sr-only"> about {listing.title}</span>
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Button>
        <Link href={href} className="editorial-link property-card-view">
          View property
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
