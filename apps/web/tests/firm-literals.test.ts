import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { literalsFromFirmSource, repoRoot, scanTree } from "../../../scripts/check-firm-literals.mjs";

const firmSource = fs.readFileSync(path.join(repoRoot, "apps/web/config/firm.ts"), "utf8");

describe("firm literal scanner", () => {
  it("reads the configured identity from firm.ts", () => {
    const literals = literalsFromFirmSource(firmSource);
    expect(literals.name.length).toBeGreaterThan(3);
    expect(literals.email).toContain("@");
    expect(literals.phone).toContain("+");
  });

  it("flags a literal planted outside the config file", () => {
    const literals = literalsFromFirmSource(firmSource);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "firm-scan-"));
    const configDir = path.join(root, "apps/web/config");
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(path.join(configDir, "firm.ts"), firmSource);
    fs.writeFileSync(path.join(root, "leak.txt"), `published name ${literals.name}`);
    const hits = scanTree(root, literals);
    expect(hits.map((hit: { file: string }) => hit.file)).toContain("leak.txt");
  });

  it("ignores the config file itself", () => {
    const literals = literalsFromFirmSource(firmSource);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "firm-clean-"));
    const configDir = path.join(root, "apps/web/config");
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(path.join(configDir, "firm.ts"), firmSource);
    expect(scanTree(root, literals)).toEqual([]);
  });
});
