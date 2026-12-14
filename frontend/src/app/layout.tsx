import type { Metadata, Viewport } from "next";
import { interTight, jakarta, outfit } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Takar: stok gudang, pembelian, dan HPP untuk usaha F&B",
  description:
    "Gudang mengajukan bahan yang kurang, purchasing memesan ke supplier, manajer melihat harga sampai HPP per menu. Satu catatan stok untuk semua.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${outfit.variable} ${interTight.variable}`}>
      <body>{children}</body>
    </html>
  );
}
