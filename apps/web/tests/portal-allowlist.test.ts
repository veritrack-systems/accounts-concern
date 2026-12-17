import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALLOWED_PREFIXES } from "@/lib/portal-proxy";

/**
 * The BFF allow-list is the single place a portal path can be silently
 * dropped: the UI calls it, the browser gets a 404, and nothing in the API
 * suite notices. This derives the paths the client actually calls from
 * `portal-api.ts` and asserts each one is allowed.
 */
function pathsCalledByTheClient(): string[] {
  const source = readFileSync(join(process.cwd(), "lib/portal-api.ts"), "utf8");
  const paths = new Set<string>();
  const pattern = /request(?:<[^>]*>)?\(\s*(`[^`]*`|"[^"]*")/g;
  for (const match of source.matchAll(pattern)) {
    const literal = match[1].slice(1, -1); // drop the quote
    const cleaned = literal.replace(/^\$\{.*?\}/, "{id}").replace(/^\//, "");
    const [head, ...rest] = cleaned.split("/");
    if (!head) continue;
    paths.add(rest.length ? `${head}/` : head);
  }
  return [...paths];
}

describe("portal proxy allow-list", () => {
  it("allows every path lib/portal-api.ts calls", () => {
    const prefixes = new Set<string>(ALLOWED_PREFIXES);
    const missing = pathsCalledByTheClient().filter((prefix) => !prefixes.has(prefix));
    expect(missing).toEqual([]);
  });

  it("covers the endpoints the team, client and security screens use", () => {
    for (const prefix of [
      "clients/",
      "companies/",
      "memberships/",
      "assignments/",
      "auth/",
      "users/",
    ]) {
      expect(ALLOWED_PREFIXES).toContain(prefix);
    }
  });

  it("keeps the allow-list narrow", () => {
    // A bare "" would allow every path; each entry must be a real prefix.
    for (const prefix of ALLOWED_PREFIXES) {
      expect(prefix.endsWith("/")).toBe(true);
      expect(prefix.length).toBeGreaterThan(1);
    }
  });
});
