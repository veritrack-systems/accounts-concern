declare module "../../../scripts/check-firm-literals.mjs" {
  export const repoRoot: string;
  export function findExampleDomains(root?: string): string[];
  export function literalsFromFirmSource(source: string): Record<string, string>;
  export function scanTree(
    root: string,
    literals: Record<string, string>,
    allowRelative?: string,
  ): Array<{ file: string; needle: string }>;
}
