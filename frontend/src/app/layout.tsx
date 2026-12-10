import type { Metadata, Viewport } from "next";
import { interTight, jakarta, outfit } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arus: lihat ke mana untung usahamu bocor",
  description:
    "Dashboard untuk usaha kuliner yang menunjukkan berapa rupiah untung yang bocor, dari mana asalnya, dan apa yang perlu ditambal.",
};

export const viewport: Viewport = {
  themeColor: "#070B14",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${outfit.variable} ${interTight.variable}`}>
      <body>{children}</body>
    </html>
  );
}
