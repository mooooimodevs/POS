import type { Metadata } from "next";
import { WasteBoard } from "@/features/demo/ui/WasteBoard";
import { PageHead } from "@/features/demo/PageHead";

export const metadata: Metadata = { title: "Papan Basi · Mode Demo Takar" };

export default function Page() {
  return (
    <>
      <PageHead title="Papan Basi dan Saran Produksi" question="Bahan apa yang harus habis hari ini, dan berapa porsi yang perlu dimasak besok?" />
      <div className="rounded-[16px] bg-void-2 p-4 shadow-[inset_0_0_0_1px_var(--color-line)] sm:p-6"><WasteBoard /></div>
    </>
  );
}
