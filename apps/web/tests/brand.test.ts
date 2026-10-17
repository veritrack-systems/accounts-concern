import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const brandRoot = path.resolve(__dirname, "../../../packages/brand");

describe("brand tokens", () => {
  it("keeps the Kente Modern palette in CSS and TypeScript together", () => {
    const css = fs.readFileSync(path.join(brandRoot, "src/tokens.css"), "utf8").toLowerCase();
    const ts = fs.readFileSync(path.join(brandRoot, "src/tokens.ts"), "utf8").toLowerCase();
    for (const hex of ["#14213d", "#e0a526", "#c4532d", "#2e7d4f", "#faf6ee"]) {
      expect(css).toContain(hex);
      expect(ts).toContain(hex);
    }
    expect(ts).toContain("plus jakarta sans");
    expect(ts).toContain("source serif 4");
  });
});
