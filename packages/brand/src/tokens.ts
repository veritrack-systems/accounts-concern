/**
 * Kente Modern palette.
 * Gold is for fills and large type on midnight, never for body text on sand.
 * Text links on sand use clay or forest, which clear WCAG AA.
 */
export const colors = {
  midnight: "#14213D",
  gold: "#E0A526",
  terracotta: "#C4532D",
  kenteGreen: "#2E7D4F",
  sand: "#FAF6EE",
  muted: "#3A4660",
  clay: "#8C3418",
  forest: "#1B5232",
  white: "#FFFFFF",
} as const;

export const fonts = {
  sans: "Plus Jakarta Sans",
  serif: "Source Serif 4",
} as const;

export const brand = { colors, fonts } as const;
