import { execSync } from "node:child_process";

/**
 * braces <=3.0.3 has no patched release. It is pulled in only by
 * eslint-config-next -> fast-glob -> micromatch, a dev-time glob helper.
 * Dependabot will open a PR when a fix is published.
 */
const ALLOWED = new Set(["GHSA-vfj7-8cjw-p6xm"]);

let raw = "";
try {
  raw = execSync("npm audit --json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
} catch (error) {
  raw = error.stdout?.toString() || "";
  if (!raw) {
    console.error(error.stderr?.toString() || error.message);
    process.exit(1);
  }
}

const report = JSON.parse(raw);
const failures = [];

for (const [name, vulnerability] of Object.entries(report.vulnerabilities ?? {})) {
  if (!["high", "critical"].includes(vulnerability.severity)) continue;
  const advisories = (vulnerability.via ?? []).filter((item) => typeof item === "object");
  if (advisories.length === 0) continue;
  const unexpected = advisories.filter((advisory) => {
    const id = String(advisory.url ?? "").split("/").pop();
    return !ALLOWED.has(id);
  });
  if (unexpected.length > 0) {
    failures.push({
      name,
      advisories: unexpected.map((advisory) => advisory.url || advisory.title),
    });
  }
}

if (failures.length > 0) {
  console.error("High or critical advisories without an allowlist entry:");
  for (const failure of failures) {
    console.error(`- ${failure.name}: ${failure.advisories.join(", ")}`);
  }
  process.exit(1);
}

console.log("npm audit: no unallowlisted high or critical advisories.");
