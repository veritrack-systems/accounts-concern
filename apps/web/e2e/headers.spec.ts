import { expect, test } from "@playwright/test";
import { firm } from "../config/firm";

test("production responses carry the security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response).not.toBeNull();
  const headers = response!.headers();
  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("nonce-");
  // Scripts must never allow unsafe-inline/unsafe-eval. style-src-attr
  // 'unsafe-inline' is intentional: a nonce cannot authorise style attributes
  // used by next/image and Cloudflare Turnstile.
  const scriptSrc =
    csp.split(";").find((directive) => directive.trim().startsWith("script-src")) ?? "";
  expect(scriptSrc).not.toContain("unsafe-inline");
  expect(scriptSrc).not.toContain("unsafe-eval");
  expect(csp).toContain("style-src-attr 'unsafe-inline'");
  expect(headers["strict-transport-security"]).toContain("max-age=63072000");
  expect(headers["strict-transport-security"]).toContain("preload");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=()");
});

test("public metadata uses the configured site origin", async ({ page, request }) => {
  const origin = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || firm.url).replace(/\/$/, "");
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  const robotsText = await robots.text();
  expect(robotsText).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  const xml = await sitemap.text();
  expect(xml).toContain(`<loc>${origin}/contact</loc>`);
  expect(xml).toContain("/tax-calendar");
  expect(xml).toContain("/services/taxation");
  expect(xml).toContain("/properties");

  await page.goto("/contact");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/contact`);
  const structuredData = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(structuredData).toMatchObject({ url: origin, image: `${origin}/opengraph-image` });
  const ogImage = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(ogImage).toBeTruthy();
  expect(new URL(ogImage!).origin).toBe(origin);
  const image = await request.get("/opengraph-image");
  expect(image.ok()).toBeTruthy();
  expect(image.headers()["content-type"]).toContain("image/png");
});
