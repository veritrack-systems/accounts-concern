import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FIRM_RELATIVE = path.join("apps", "web", "config", "firm.ts");

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".next-dev",
  "coverage",
  "dist",
  "build",
  "out",
  "staticfiles",
  "__pycache__",
  ".venv",
  "venv",
  "playwright-report",
  "test-results",
  "blob-report",
  ".ruff_cache",
  ".pytest_cache",
  ".turbo",
]);

const SKIP_FILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "uv.lock", ".env", ".env.local"]);

const KEYS = ["name", "tagline", "email", "consultationsEmail", "supportEmail", "phone", "phoneE164", "url", "street", "postalAddress"];

/**
 * @param {string} source
 * @returns {Record<string, string>}
 */
export function literalsFromFirmSource(source) {
  const literals = {};
  for (const key of KEYS) {
    const match = source.match(new RegExp(`${key}:\\s*"([^"]*)"`));
    if (!match || match[1].trim().length < 4) {
      throw new Error(`firm.ts is missing a usable ${key} literal`);
    }
    literals[key] = match[1];
  }
  // Include every partner and alternative contact, while allowing references
  // back to the firm object rather than repeated contact strings.
  const contactFields = /\b(fullName|email|phone|phoneE164|secondaryPhone|secondaryPhoneE164):\s*"([^"]+)"/g;
  let index = 0;
  for (const match of source.matchAll(contactFields)) {
    literals[`${match[1]}.${index++}`] = match[2];
  }
  return literals;
}

function isEnvLocal(name) {
  return name === ".env" || name === ".env.local" || (name.startsWith(".env.") && name.endsWith(".local"));
}

/** @param {string} root */
function* textFiles(root, maxBytes = Infinity) {
  function* walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name) || isEnvLocal(entry.name) || SKIP_FILES.has(entry.name)) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        yield* walk(full);
      } else if (entry.isFile() && fs.statSync(full).size <= maxBytes) {
        const buffer = fs.readFileSync(full);
        if (!buffer.includes(0)) {
          yield { file: path.relative(root, full), text: buffer.toString("utf8") };
        }
      }
    }
  }

  yield* walk(root);
}

/**
 * @param {string} root
 * @param {Record<string, string>} literals
 * @param {string} [allowRelative]
 * @returns {Array<{ file: string, needle: string }>}
 */
export function scanTree(root, literals, allowRelative = FIRM_RELATIVE) {
  const needles = [...new Set(Object.values(literals))].map((value) => value.toLowerCase());
  const hits = [];
  for (const { file, text } of textFiles(root, 1_000_000)) {
    if (file === allowRelative) continue;
    const lower = text.toLowerCase();
    const needle = needles.find((value) => lower.includes(value));
    if (needle) hits.push({ file: file.split(path.sep).join("/"), needle });
  }
  return hits;
}

/** @param {string} [root] */
export function findExampleDomains(root = repoRoot) {
  // Match a reserved top-level domain without matching dot-prefixed env template names.
  const domain = /(?<![\w.\\-])(?:[a-z0-9-]+\.)+example(?![\w-]|\.[a-z0-9-])/i;
  const hits = [];
  for (const { file, text } of textFiles(root)) {
    if (domain.test(text)) hits.push(file.split(path.sep).join("/"));
  }
  return hits;
}

export function assertLiteralsAppearOnce(source, literals) {
  const lower = source.toLowerCase();
  for (const value of new Set(Object.values(literals))) {
    const count = lower.split(value.toLowerCase()).length - 1;
    if (count !== 1) {
      throw new Error(`Each firm literal must appear once in firm.ts (found ${count}).`);
    }
  }
}

export function checkRepo(root = repoRoot) {
  const firmPath = path.join(root, FIRM_RELATIVE);
  const source = fs.readFileSync(firmPath, "utf8");
  const literals = literalsFromFirmSource(source);
  assertLiteralsAppearOnce(source, literals);
  return scanTree(root, literals);
}

function main() {
  const hits = checkRepo();
  if (hits.length === 0) {
    console.log("Firm literals appear only in apps/web/config/firm.ts.");
    return 0;
  }
  console.error("Firm name or contact details are hard-coded outside apps/web/config/firm.ts:");
  for (const hit of hits) {
    console.error(`- ${hit.file}`);
  }
  return 1;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
