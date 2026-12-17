import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findMissingNativeBindings } from "../../../scripts/check-native-lockfile.mjs";

const lockfile = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../package-lock.json"), "utf8"));

describe("native dependency lockfile", () => {
  it("contains all declared platform bindings at their pinned versions", () => {
    expect(findMissingNativeBindings(lockfile.packages)).toEqual([]);
  });

  it("detects a missing Linux Rolldown binding even when macOS is present", () => {
    const packages = structuredClone(lockfile.packages);
    delete packages["node_modules/@rolldown/binding-linux-x64-gnu"];
    expect(findMissingNativeBindings(packages)).toEqual([
      `node_modules/rolldown: @rolldown/binding-linux-x64-gnu@${lockfile.packages["node_modules/rolldown"].optionalDependencies["@rolldown/binding-linux-x64-gnu"]}`,
    ]);
  });

  it("rejects a mismatched hoisted CSS binding when the nested binding is missing", () => {
    const packages = structuredClone(lockfile.packages);
    const parent = "node_modules/vite/node_modules/lightningcss";
    const binding = "lightningcss-linux-x64-gnu";
    const source = packages[parent] ?? packages["node_modules/lightningcss"];
    packages[parent] = {
      ...structuredClone(source),
      optionalDependencies: {
        ...structuredClone(source.optionalDependencies),
        [binding]: "9.9.9",
      },
    };
    delete packages[`node_modules/vite/node_modules/${binding}`];
    expect(findMissingNativeBindings(packages)).toEqual([`${parent}: ${binding}@9.9.9`]);
  });
});
