/** Burgundy sampled from both supplied logos: dominant RGB (106, 2, 29). */
export const colors = {
  burgundy: "#6A021D",
  burgundyDeep: "#450D1D",
  ivory: "#F8F5F0",
  parchment: "#EEE8DF",
  brass: "#B99355",
  ink: "#292425",
  muted: "#655D5B",
  line: "#DCD3C9",
  white: "#FFFFFF",
  // Compatibility names let existing pages share the refreshed system.
  midnight: "#450D1D",
  gold: "#B99355",
  terracotta: "#6A021D",
  kenteGreen: "#586457",
  sand: "#F8F5F0",
  clay: "#6A021D",
  forest: "#485647",
} as const;
export const fonts = { sans: "Plus Jakarta Sans", serif: "Source Serif 4" } as const;
export const brand = {
  colors, fonts,
  radius: { control: "4px", panel: "8px" },
  spacing: { unit: "4px", section: "96px", sectionMobile: "56px" },
  type: { body: "16px", label: "11px", display: "clamp(3rem, 5vw, 5.25rem)" },
} as const;
