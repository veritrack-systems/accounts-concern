import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { firm } from "@/config/firm";
import { FirmJsonLd } from "@/components/json-ld";
import { siteUrl } from "@/lib/site";
import { colors } from "@accounts/brand";
import "./globals.css";

const sans = localFont({
  src: "../../../packages/brand/fonts/plus-jakarta-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-jakarta",
  display: "swap",
});

const serif = localFont({
  src: [
    { path: "../../../packages/brand/fonts/source-serif-4-latin.woff2", weight: "400 700", style: "normal" },
    { path: "../../../packages/brand/fonts/source-serif-4-italic-latin.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-source-serif",
  display: "swap",
});

const origin = siteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: {
    default: firm.name,
    template: `%s · ${firm.name}`,
  },
  description: "Accounting, bookkeeping, taxation, audit and business advisory for individuals and organisations in Ghana.",
  applicationName: firm.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_GH",
    url: origin,
    siteName: firm.name,
    title: firm.name,
    description: "Accounting, bookkeeping, taxation, audit and business advisory in Ghana.",
  },
  twitter: {
    card: "summary_large_image",
    title: firm.name,
    description: "Accounting, bookkeeping, taxation, audit and business advisory in Ghana.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: colors.burgundy,
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? "";

  return (
    <html lang="en-GH" className={`${sans.variable} ${serif.variable}`}>
      <body className="font-sans antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-gold focus:px-4 focus:py-2 focus:font-semibold focus:text-midnight"
        >
          Skip to content
        </a>
        {children}
        <FirmJsonLd nonce={nonce} />
      </body>
    </html>
  );
}
