import type { MetadataRoute } from "next";
import { getInsights } from "@/lib/insights";
import { services } from "@/lib/services";
import { siteUrl, staticPaths } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl();
  const paths = [
    ...staticPaths,
    ...services.map((service) => `/services/${service.slug}`),
    ...getInsights().map((insight) => `/insights/${insight.slug}`),
  ];
  return paths.map((path) => ({
    url: `${origin}${path === "/" ? "" : path}`,
    changeFrequency: path.startsWith("/insights/") ? "monthly" : "weekly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
