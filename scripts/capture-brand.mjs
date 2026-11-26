import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist/brand");
await fs.mkdir(out, { recursive: true });
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (
  process.platform === "darwin" && existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined
);
const browser = await chromium.launch({ channel });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => localStorage.setItem("ac-cookie-notice", "acknowledged"));
  for (const [route, name] of [["/", "home-desktop"], ["/about", "about-desktop"], ["/contact", "contact-desktop"]]) {
    const response = await page.goto("http://127.0.0.1:3000" + route);
    if (!response?.ok()) throw new Error("Unable to capture " + route);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, name + ".png"), fullPage: true });
    if (route === "/") await page.screenshot({ path: path.join(out, "home-first-view.png") });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:3000/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, "home-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1200, height: 1000 });
  for (const [file, pdf, options] of [
    ["letterhead.html", "letterhead.pdf", { format: "A4" }],
    ["ko-business-card.html", "ko-business-card.pdf", { width: "96mm", height: "56mm" }],
    ["kb-business-card.html", "kb-business-card.pdf", { width: "96mm", height: "56mm" }],
    ["brand-preview.html", "brand-guide.pdf", { format: "A4" }],
  ]) {
    await page.goto(pathToFileURL(path.join(out, file)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: path.join(out, pdf), printBackground: true, preferCSSPageSize: true, ...options });
    if (file === "letterhead.html") {
      await page.locator(".letterhead").screenshot({ path: path.join(out, "letterhead-preview.png") });
    }
    if (file.endsWith("business-card.html")) {
      const initials = file.slice(0, 2);
      await page.locator(".card.front").screenshot({ path: path.join(out, initials + "-card-front.png") });
      await page.locator(".card.back").screenshot({ path: path.join(out, initials + "-card-back.png") });
    }
  }
  await page.setViewportSize({ width: 1200, height: 1200 });
  await page.goto(pathToFileURL(path.join(out, "social-template.html")).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, "social-template.png") });
  await page.goto(pathToFileURL(path.join(out, "brand-preview.html")).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, "brand-preview.png"), fullPage: true });
  console.log("PDFs and visual previews: " + out);
} finally { await browser.close(); }
