import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Fail a CodeQL job on any result whose security-severity is high or critical
 * (or unknown). GitHub code scanning is not enabled on this repository, so the
 * SARIF cannot be uploaded and the analyze action's default upload would fail.
 * Instead, analyze writes `output: sarif-results`, and this script reads it.
 *
 * Usage: node scripts/check-sarif.mjs <results-dir>
 * Exits 0 when no high/critical findings are present, 1 otherwise.
 */

const dir = process.argv[2] ?? "sarif-results";
if (!existsSync(dir)) {
  console.error(`SARIF directory not found: ${dir}`);
  process.exit(1);
}

const files = readdirSync(dir, { recursive: true })
  .map((entry) => String(entry))
  .filter((entry) => entry.endsWith(".sarif"));

if (files.length === 0) {
  console.error(`No .sarif files found under ${dir}`);
  process.exit(1);
}

function severityOf(result) {
  const raw =
    result?.properties?.["security-severity"] ??
    result?.rule?.properties?.["security-severity"] ??
    "";
  const numeric = Number.parseFloat(String(raw));
  if (!Number.isFinite(numeric)) return null;
  if (numeric >= 7) return "high/critical";
  return null;
}

const failures = [];
for (const file of files) {
  const parsed = JSON.parse(readFileSync(join(dir, file), "utf8"));
  for (const run of parsed.runs ?? []) {
    const rulesById = new Map();
    for (const rule of run?.tool?.driver?.rules ?? []) {
      if (rule?.id) rulesById.set(rule.id, rule);
    }
    for (const result of run.results ?? []) {
      const ruleId = result.ruleId ?? result.rule?.id ?? "(unknown)";
      const rule = result.rule?.properties ? result.rule : rulesById.get(ruleId);
      const severity = severityOf({ ...result, rule });
      if (!severity) continue;
      const location = result.locations?.[0]?.physicalLocation?.artifactLocation?.uri ?? "?";
      const line = result.locations?.[0]?.physicalLocation?.region?.startLine ?? "?";
      failures.push(`${ruleId} (${severity}) at ${location}:${line}: ${result.message?.text ?? ""}`);
    }
  }
}

if (failures.length > 0) {
  console.error(`CodeQL found ${failures.length} high or critical result(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`CodeQL: no high or critical findings in ${files.length} SARIF file(s).`);
