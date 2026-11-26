import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ version?: string, optionalDependencies?: Record<string, string> }} PackageEntry */

/** @param {Record<string, PackageEntry>} packages */
export function findMissingNativeBindings(packages) {
  const missing = [];
  for (const [parent, entry] of Object.entries(packages)) {
    if (!/(?:^|\/)node_modules\/(?:rolldown|lightningcss)$/.test(parent)) continue;
    for (const [name, version] of Object.entries(entry.optionalDependencies ?? {})) {
      let directory = parent;
      let resolved;
      while (true) {
        const prefix = directory === "." ? "" : `${directory}/`;
        resolved = packages[`${prefix}node_modules/${name}`];
        if (resolved || directory === ".") break;
        directory = path.posix.dirname(directory);
      }
      if (resolved?.version !== version) missing.push(`${parent}: ${name}@${version}`);
    }
  }
  return missing;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lockfile = JSON.parse(fs.readFileSync(path.join(repoRoot, "package-lock.json"), "utf8"));
  const missing = findMissingNativeBindings(lockfile.packages);
  if (missing.length) {
    console.error("package-lock.json is missing pinned native optional dependencies:");
    for (const entry of missing) console.error(`- ${entry}`);
    process.exitCode = 1;
  } else {
    console.log("Rolldown and Lightning CSS native bindings are present in the lockfile for all declared platforms.");
  }
}
