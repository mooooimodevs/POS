import type { Metadata, Viewport } from "next";
import { GameClient } from "@/features/game/GameClient";

export const metadata: Metadata = {
  title: "Pulau Rempah | Takar",
  description: "Game petualangan 3D di browser: jelajahi pulau, cari lima bahan, lalu masak nasi goreng.",
};

export const viewport: Viewport = { themeColor: "#7cc4ee", viewportFit: "cover" };

export default function GamePage() {
  return <GameClient />;
}
