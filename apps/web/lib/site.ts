import { firm } from "@/config/firm";

export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const value = configured && configured.length > 0 ? configured : firm.url;
  return value.replace(/\/$/, "");
}

export function formatAddress(): string[] {
  return [firm.address.street, firm.address.locality, firm.address.region, firm.address.country];
}

export function formatAddressLine(): string {
  return formatAddress().join(", ");
}

export const primaryNav = [
  { href: "/about", label: "About" },
  { href: "/services", label: "Services" },
  { href: "/industries", label: "Industries" },
  { href: "/insights", label: "Insights" },
  { href: "/tax-calendar", label: "Tax calendar" },
  { href: "/contact", label: "Contact" },
] as const;

export const staticPaths = [
  "/",
  "/about",
  "/services",
  "/industries",
  "/insights",
  "/tax-calendar",
  "/contact",
  "/book",
  "/privacy",
  "/terms",
  "/cookies",
  "/login",
] as const;
