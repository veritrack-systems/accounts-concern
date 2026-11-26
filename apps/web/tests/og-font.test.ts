import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decompress } from "wawoff2";
import { staticFontFromVariable } from "../lib/sfnt";

function tableTags(font: Buffer): string[] {
  const count = font.readUInt16BE(4);
  return Array.from({ length: count }, (_, index) => font.toString("latin1", 12 + index * 16, 16 + index * 16));
}

describe("open graph font", () => {
  it("turns the self-hosted variable Source Serif file into a static face", async () => {
    const woff = await readFile(path.resolve(__dirname, "../../../packages/brand/fonts/source-serif-4-latin.woff2"));
    const decoded = Buffer.from(await decompress(woff));
    const face = staticFontFromVariable(decoded);
    expect(face.readUInt32BE(0)).toBe(0x00010000);
    const family = Buffer.alloc("Source Serif 4".length * 2);
    for (let index = 0; index < "Source Serif 4".length; index += 1) {
      family.writeUInt16BE("Source Serif 4".charCodeAt(index), index * 2);
    }
    expect(tableTags(decoded)).toContain("fvar");
    expect(tableTags(face)).not.toContain("fvar");
    expect(tableTags(face)).toContain("glyf");
    expect(face.includes(family)).toBe(true);
  });
});
