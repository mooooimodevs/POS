import type { Metadata } from "next";
import { PromoCheck } from "@/demo/ui/PromoCheck";
import { PageHead } from "@/demo/PageHead";

export const metadata: Metadata = { title: "Cek Promo · Mode Demo Tambal" };

export default function Page() {
  return (
    <>
      <PageHead title="Cek Promo" question="Promo bulan ini menambah untung, atau cuma menambah ramai?" />
      <div className="rounded-[16px] bg-void-2 p-4 shadow-[inset_0_0_0_1px_var(--color-line)] sm:p-6"><PromoCheck /></div>
    </>
  );
}
