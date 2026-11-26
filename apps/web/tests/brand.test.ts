import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { colors, fonts } from "@accounts/brand";
import { firm } from "../config/firm";
import { postOfficeBoxNumber } from "../lib/site";
const brandRoot = path.resolve(__dirname, "../../../packages/brand");
const webRoot = path.resolve(__dirname, "..");
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a: string, b: string) {
  const [dark, light] = [luminance(a), luminance(b)].sort((a, b) => a - b);
  return (light + .05) / (dark + .05);
}
describe("brand system", () => {
  it("keeps the sampled palette in CSS and TypeScript together", () => {
    const css = fs.readFileSync(path.join(brandRoot, "src/tokens.css"), "utf8").toLowerCase();
    for (const hex of Object.values(colors)) expect(css).toContain(hex.toLowerCase());
    expect(colors.burgundy).toBe("#6A021D");
    expect(fonts.sans).toBe("Plus Jakarta Sans");
    expect(fonts.serif).toBe("Source Serif 4");
  });
  it("keeps body text, links and primary buttons above WCAG AA contrast", () => {
    for (const [text, background] of [
      [colors.ink, colors.ivory], [colors.muted, colors.ivory],
      [colors.burgundy, colors.ivory], [colors.white, colors.burgundy],
      [colors.ivory, colors.burgundyDeep],
    ]) expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
    for (const [text, background] of [
      [colors.ink, colors.ivory], [colors.muted, colors.ivory],
      [colors.muted, colors.parchment],
    ]) expect(contrast(text, background)).toBeGreaterThanOrEqual(7);
  });
  it("keeps the corrected controls above their contrast floors", () => {
    // Skip link and the not-found action: white on burgundy, against the ivory page.
    expect(contrast(colors.white, colors.burgundy)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.burgundy, colors.ivory)).toBeGreaterThanOrEqual(3);
    // Login contact button: ivory fill on the deep burgundy panel, burgundy label on ivory.
    expect(contrast(colors.ivory, colors.burgundyDeep)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.burgundy, colors.ivory)).toBeGreaterThanOrEqual(4.5);
  });
  it("does not paint the skip link or not-found action in brass", () => {
    const layout = fs.readFileSync(path.join(webRoot, "app/layout.tsx"), "utf8");
    expect(layout).not.toContain("bg-gold");
    expect(layout).toContain("focus:bg-burgundy");
    expect(layout).toContain("focus:text-white");
    const missing = fs.readFileSync(path.join(webRoot, "app/not-found.tsx"), "utf8");
    expect(missing).not.toContain("bg-gold");
    expect(missing).toContain("<Button");
    const login = fs.readFileSync(path.join(webRoot, "app/(site)/login/page.tsx"), "utf8");
    expect(login).toContain('variant="secondary"');
  });
  it("derives the post office box number from the firm address", () => {
    const box = postOfficeBoxNumber(firm.address.postalAddress);
    expect(box).not.toContain(",");
    expect(firm.address.postalAddress).toContain(`Box ${box}`);
  });
  it("keeps web and export marks identical", () => {
    for (const name of ["mark.svg", "mark-white.svg", "mark-burgundy.svg"]) {
      expect(fs.readFileSync(path.join(brandRoot, "assets", name), "utf8")).toBe(fs.readFileSync(path.resolve(__dirname, "../public/brand", name), "utf8"));
    }
  });
});
