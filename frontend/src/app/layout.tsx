import type { Viewport } from "next";
import { jakarta, outfit } from "./fonts";
import "./globals.css";

// the game keeps its controls clear of the notch by itself
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${outfit.variable}`}>
      <body>{children}</body>
    </html>
  );
}
