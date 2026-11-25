import path from "node:path";
import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { SECURITY_HEADERS } from "./lib/security";

loadEnvConfig(path.join(process.cwd(), "../.."));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@accounts/brand"],
  serverExternalPackages: ["wawoff2"],
  async redirects() {
    const services = {
      "accounting-bookkeeping": "accounting",
      "final-accounts": "accounting",
      "tax-vat": "taxation",
      payroll: "bookkeeping",
      "audit-support": "external-audit",
      advisory: "business-advisory",
    };
    return Object.entries(services).map(([from, to]) => ({
      source: `/services/${from}`, destination: `/services/${to}`, permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS.map((header) => ({ key: header.key, value: header.value })),
      },
    ];
  },
};

// A production build must not replace files used by a running dev server.
export default function config(phase: string): NextConfig {
  return {
    ...nextConfig,
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
}
