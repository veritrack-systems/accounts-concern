export type PropertyPhoto = {
  /** Path relative to apps/web/public. */
  src: `/properties/${string}`;
  /** Describes the view for screen readers and if the image fails to load. */
  alt: string;
  /** Short label shown with the photo in the gallery. */
  caption?: string;
};

export type PropertyListing = {
  /** Stable, unique identifier, used for the detail page and enquiry link. */
  slug: string;
  /** The firm's reference for the property. */
  code: string;
  title: string;
  category: "Residential" | "Commercial" | "Investment";
  location: string;
  /** Asking price in US dollars, as supplied with the listing. */
  priceUsd: number;
  bedrooms: number;
  description: string;
  features: readonly string[];
  /** Cover photo, also the first image on the listing page. */
  image: PropertyPhoto;
  /** Additional photos. The cover is added automatically when this is omitted. */
  gallery?: readonly PropertyPhoto[];
};

const ota1002Gallery: readonly PropertyPhoto[] = [
  {
    src: "/properties/ota1002/ota1002-01.jpg",
    alt: "Two-storey pale green house with white columns, arched windows and first-floor balconies.",
    caption: "Front elevation",
  },
  {
    src: "/properties/ota1002/ota1002-02.jpg",
    alt: "Driveway and side entrance of the green house with cars parked on the paved forecourt.",
    caption: "Driveway",
  },
  {
    src: "/properties/ota1002/ota1002-03.jpg",
    alt: "Side walkway with tall windows, white downpipes, air-conditioning units and tiled paving.",
    caption: "Side walkway",
  },
  {
    src: "/properties/ota1002/ota1002-04.jpg",
    alt: "Gated frontage of the property with green walls, blue tiled columns and a tiled forecourt.",
    caption: "Gated forecourt",
  },
  {
    src: "/properties/ota1002/ota1002-05.jpg",
    alt: "Double-height entrance hall with a chandelier, a staircase and a first-floor balcony.",
    caption: "Entrance hall",
  },
  {
    src: "/properties/ota1002/ota1002-06.jpg",
    alt: "Double-height living hall with a wraparound balcony, columns and tall grilled windows.",
    caption: "Living hall",
  },
  {
    src: "/properties/ota1002/ota1002-07.jpg",
    alt: "Staircase with stainless-steel and brass handrails against pale blue walls.",
    caption: "Staircase",
  },
  {
    src: "/properties/ota1002/ota1002-08.jpg",
    alt: "Hallway with stepped tiled floor, a dark tile border and pale blue walls.",
    caption: "Hallway",
  },
  {
    src: "/properties/ota1002/ota1002-09.jpg",
    alt: "Upper hallway with blue walls, white columns, dark timber doors and tiled floor.",
    caption: "Upper hallway",
  },
  {
    src: "/properties/ota1002/ota1002-10.jpg",
    alt: "Large empty living room with arched grilled windows, ceiling fans and an air conditioner.",
    caption: "Living room",
  },
  {
    src: "/properties/ota1002/ota1002-11.jpg",
    alt: "Empty living room with a glossy tiled floor, ceiling light and person standing in the doorway.",
    caption: "Second living room",
  },
  {
    src: "/properties/ota1002/ota1002-12.jpg",
    alt: "Kitchen with white cabinets, granite worktops, a central island and a timber door.",
    caption: "Kitchen island",
  },
  {
    src: "/properties/ota1002/ota1002-13.jpg",
    alt: "Kitchen with white cabinetry, a window over the sink and an air conditioner.",
    caption: "Kitchen",
  },
  {
    src: "/properties/ota1002/ota1002-14.jpg",
    alt: "Kitchen with a built-in oven, gas hob, extractor hood and white cabinets.",
    caption: "Cooking area",
  },
  {
    src: "/properties/ota1002/ota1002-15.jpg",
    alt: "Bathroom with a corner whirlpool bath, a toilet and tiled walls.",
    caption: "Whirlpool bathroom",
  },
  {
    src: "/properties/ota1002/ota1002-16.jpg",
    alt: "Bathroom with a timber vanity, vessel basin and a curved glass shower enclosure.",
    caption: "Shower room",
  },
  {
    src: "/properties/ota1002/ota1002-17.jpg",
    alt: "Bathroom vanity with a vessel basin, mirror and tall timber cabinets.",
    caption: "Vanity",
  },
  {
    src: "/properties/ota1002/ota1002-18.jpg",
    alt: "Bathroom with a pedestal basin, mirror, glass shelf and towel ring.",
    caption: "Guest bathroom",
  },
  {
    src: "/properties/ota1002/ota1002-19.jpg",
    alt: "Built-in timber wardrobes with hanging rails and drawers in a bedroom.",
    caption: "Wardrobes",
  },
  {
    src: "/properties/ota1002/ota1002-20.jpg",
    alt: "Corner view of built-in timber wardrobes with drawers and a light blue wall above.",
    caption: "Second wardrobe",
  },
];

/**
 * Approved listings only. Details are taken from the firm's property schedule;
 * photos live in apps/web/public/properties. Update this file to publish or
 * withdraw a listing.
 */
export const propertyListings: readonly PropertyListing[] = [
  {
    slug: "ota1002",
    code: "OTA1002",
    title: "Seven-master-bedroom house",
    category: "Residential",
    location: "Weija SCC, Accra",
    priceUsd: 400_000,
    bedrooms: 7,
    description:
      "A substantial seven-master-bedroom house at Weija SCC with expansive living spaces, a fitted kitchen with a central island, generously sized en-suite bathrooms and a double-height entrance hall. The gated compound has a paved forecourt and parking for several vehicles.",
    features: [
      "Seven master bedrooms",
      "Fitted kitchen with island",
      "Whirlpool bath and en-suite bathrooms",
      "Double-height entrance hall",
      "Gated compound with paved forecourt",
      "Air conditioning",
    ],
    image: ota1002Gallery[0],
    gallery: ota1002Gallery,
  },
  {
    slug: "ben1001",
    code: "BEN1001",
    title: "Three-bedroom house with a large compound",
    category: "Residential",
    location: "Awoshie Last Stop, Accra",
    priceUsd: 96_000,
    bedrooms: 3,
    description:
      "A three-bedroom house with a large compound at Awoshie Last Stop, offered at US$96,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/ben1001.jpg",
      alt: "Single-storey house with a brown tiled roof and a car parked in the compound at Awoshie Last Stop.",
    },
  },
  {
    slug: "ben1002",
    code: "BEN1002",
    title: "Four-bedroom house",
    category: "Residential",
    location: "Awoshie Last Stop, Accra",
    priceUsd: 200_000,
    bedrooms: 4,
    description: "A four-bedroom house at Awoshie Last Stop, offered at US$200,000.",
    features: [],
    image: {
      src: "/properties/ben1002.jpg",
      alt: "Two-storey white house with a balcony and a black patterned security gate at Awoshie Last Stop.",
    },
  },
  {
    slug: "ben1003",
    code: "BEN1003",
    title: "Five-bedroom house with a large compound",
    category: "Residential",
    location: "Awoshie Last Stop, Accra",
    priceUsd: 120_000,
    bedrooms: 5,
    description:
      "A five-bedroom house with a large compound at Awoshie Last Stop, offered at US$120,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/ben1003.jpg",
      alt: "Single-storey cream house with a concrete roof and a walled compound at Awoshie Last Stop.",
    },
  },
  {
    slug: "boa1001",
    code: "BOA1001",
    title: "Three-bedroom house with a large compound",
    category: "Residential",
    location: "Santa Maria, Accra",
    priceUsd: 130_000,
    bedrooms: 3,
    description:
      "A three-bedroom house with a large compound at Santa Maria, offered at US$130,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/boa1001.jpg",
      alt: "Single-storey grey house with red window trim and a walled compound at Santa Maria.",
    },
  },
  {
    slug: "oga1001",
    code: "OGA1001",
    title: "Five-bedroom house with a large compound",
    category: "Residential",
    location: "Near West Hills Mall, Accra",
    priceUsd: 180_000,
    bedrooms: 5,
    description:
      "A five-bedroom house with a large compound near West Hills Mall, offered at US$180,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/oga1001.jpg",
      alt: "Two-storey white house with arched windows, a columned entrance and a paved driveway near West Hills Mall.",
    },
  },
  {
    slug: "all1001",
    code: "ALL1001",
    title: "Four-bedroom house with a large compound",
    category: "Residential",
    location: "Opposite West Hills Mall, Accra",
    priceUsd: 200_000,
    bedrooms: 4,
    description:
      "A four-bedroom house with a large compound opposite West Hills Mall, offered at US$200,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/all1001.jpg",
      alt: "Two-storey house with a columned porch, photographed at dusk opposite West Hills Mall.",
    },
  },
  {
    slug: "ota1001",
    code: "OTA1001",
    title: "Three-bedroom house",
    category: "Residential",
    location: "Gbawe, Accra",
    priceUsd: 130_000,
    bedrooms: 3,
    description: "A three-bedroom house at Gbawe, offered at US$130,000.",
    features: [],
    image: {
      src: "/properties/ota1001.jpg",
      alt: "Single-storey house with stone cladding and a red entrance porch at Gbawe.",
    },
  },
  {
    slug: "naa1001",
    code: "NAA1001",
    title: "Five-bedroom house with a large compound",
    category: "Residential",
    location: "Papase, off Kasoa Bawjiase Road",
    priceUsd: 70_000,
    bedrooms: 5,
    description:
      "A five-bedroom house with a large compound at Papase, off the Kasoa Bawjiase Road, offered at US$70,000.",
    features: ["Large compound"],
    image: {
      src: "/properties/naa1001.jpg",
      alt: "Single-storey yellow house with arched verandas and stone-clad columns at Papase.",
    },
  },
  {
    slug: "att1001-5",
    code: "ATT1001-5",
    title: "Three-bedroom house",
    category: "Residential",
    location: "Adjiringanor, Accra",
    priceUsd: 287_000,
    bedrooms: 3,
    description:
      "A three-bedroom house at Adjiringanor, part of the ATT1001–5 group, offered at US$287,000.",
    features: [],
    image: {
      src: "/properties/att1001-5.jpg",
      alt: "Two-storey grey and white house with a first-floor balcony and a house-for-sale banner at Adjiringanor.",
    },
  },
];

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function listingPhotos(listing: PropertyListing): readonly PropertyPhoto[] {
  return listing.gallery ?? [listing.image];
}
