import { propertyListings } from "../config/properties";
import { getInsights } from "../lib/insights";
import { services } from "../lib/services";
import { staticPaths } from "../lib/site";

export function allPaths(): string[] {
  return [
    ...staticPaths,
    ...services.map((service) => `/services/${service.slug}`),
    ...getInsights().map((insight) => `/insights/${insight.slug}`),
    ...propertyListings.map((listing) => `/properties/${listing.slug}`),
  ];
}
