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
const vulnerabilities = report.vulnerabilities ?? {};
const failures = [];

/**
 * `via` entries are either advisory objects or the name of another package
 * entry in `report.vulnerabilities`. Resolve names so a vulnerable dependency
 * reached only through a string reference is not skipped. Advisories without
 * a resolvable object still fail closed (they are high/critical by severity).
 */
function advisoriesFor(name, seen = new Set()) {
  if (seen.has(name)) return [];
  seen.add(name);
  const vulnerability = vulnerabilities[name];
  const entries = vulnerability?.via ?? [];
  const advisories = [];
  for (const entry of entries) {
    if (entry && typeof entry === "object") {
      advisories.push(entry);
    } else if (typeof entry === "string" && vulnerabilities[entry]) {
      advisories.push(...advisoriesFor(entry, seen));
    }
  }
  return advisories;
}

for (const [name, vulnerability] of Object.entries(vulnerabilities)) {
  if (!["high", "critical"].includes(vulnerability.severity)) continue;
  const advisories = advisoriesFor(name);
  if (advisories.length === 0) {
    // No advisory object anywhere on this chain: fail closed rather than skip.
    failures.push({ name, advisories: [`unresolved advisory (severity ${vulnerability.severity})`] });
    continue;
  }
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
