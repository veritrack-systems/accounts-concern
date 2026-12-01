export type PropertyListing = {
  /** Stable, unique identifier, used for the enquiry link. */
  slug: string;
  title: string;
  category: "Residential" | "Commercial" | "Investment";
  location: string;
  description: string;
  image: {
    /** Path relative to apps/web/public. */
    src: `/properties/${string}`;
    alt: string;
  };
};

export const propertyListings: readonly PropertyListing[] = [];
