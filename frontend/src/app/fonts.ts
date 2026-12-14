import localFont from "next/font/local";

// Self-hosted through next/font so the fallback gets metric overrides (no layout shift).
// Plus Jakarta Sans: body, UI and numbers (tabular figures).
export const jakarta = localFont({
  src: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Arial",
});

// Outfit: section and page headings.
export const outfit = localFont({
  src: "../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: "Arial",
});

// Inter Tight: the landing H1 only, at 300.
export const interTight = localFont({
  src: "../../node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2",
  variable: "--font-inter-tight",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: "Arial",
});
