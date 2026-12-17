import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/portal-api";

describe("post-login destination", () => {
  it("accepts safe portal paths", () => {
    expect(safeNextPath("?next=%2Fportal%2Fdocuments")).toBe("/portal/documents");
    expect(safeNextPath("")).toBe("/portal");
  });

  it("rejects external, protocol-relative and credential tricks", () => {
    for (const bad of [
      "https://evil.invalid/",
      "//evil.invalid/",
      "/\\evil.invalid/",
      "javascript:alert(1)",
      "/portalx",
      "/admin/",
      "/portal/login",
    ]) {
      expect(safeNextPath(`?next=${encodeURIComponent(bad)}`)).toBe("/portal");
    }
  });
});
