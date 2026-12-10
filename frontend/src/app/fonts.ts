import localFont from "next/font/local";

// Three families, self-hosted from @fontsource-variable (OFL) and loaded
// through next/font so the fallback gets metric overrides (no layout shift).
// Plus Jakarta Sans: body, UI text, labels and numbers (tabular figures).
export const jakarta = localFont({
  src: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Arial",
});

// Outfit: headlines only. Regular weight for section headings; the hero H1
// runs at 800 as the one heavy display moment on the page.
export const outfit = localFont({
  src: "../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: "Arial",
});

// Inter Tight: hero H1 only, at 300 (light). Tight default spacing and neutral
// grotesque shapes give the one big heading a crisp product-UI feel.
export const interTight = localFont({
  src: "../../node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2",
  variable: "--font-inter-tight",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: "Arial",
});
