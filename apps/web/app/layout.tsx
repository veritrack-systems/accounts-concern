import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Source_Serif_4 } from "next/font/google";
import { headers } from "next/headers";
import { firm } from "@/config/firm";
import { FirmJsonLd } from "@/components/json-ld";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
  description: "Accounting, tax, payroll and advisory for Ghanaian businesses.",
  applicationName: firm.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_GH",
    url: origin,
    siteName: firm.name,
    title: firm.name,
    description: "Accounting, tax, payroll and advisory for Ghanaian businesses.",
  },
  twitter: {
    card: "summary_large_image",
    title: firm.name,
    description: "Accounting, tax, payroll and advisory for Ghanaian businesses.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#14213D",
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
