import { firm } from "@/config/firm";

export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const value = configured && configured.length > 0 ? configured : firm.url;
  return value.replace(/\/$/, "");
}

export function formatAddress(): string[] {
  return [firm.address.street, firm.address.postalAddress];
}

export function formatAddressLine(): string {
  return formatAddress().join(", ");
}

/** The box number only, parsed from the postal address kept in firm.ts. */
export function postOfficeBoxNumber(postalAddress: string): string {
  const match = postalAddress.match(/P\.O\.\s*Box\s+([^,]+)/i);
  const box = match?.[1]?.trim();
  if (!box) throw new Error("firm.ts postal address has no post office box number.");
  return box;
}

export const primaryNav = [
  { href: "/about", label: "About" },
  { href: "/services", label: "Services" },
  { href: "/industries", label: "Industries" },
  { href: "/insights", label: "Insights" },
  { href: "/tax-calendar", label: "Tax calendar" },
  { href: "/properties", label: "Property opportunities" },
  { href: "/contact", label: "Contact" },
] as const;

export const staticPaths = [
  "/",
  "/about",
  "/services",
  "/industries",
  "/properties",
  "/insights",
  "/tax-calendar",
  "/contact",
  "/book",
  "/privacy",
  "/terms",
  "/cookies",
  "/login",
] as const;
