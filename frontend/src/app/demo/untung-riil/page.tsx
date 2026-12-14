import type { Metadata } from "next";
import { ChannelProfit } from "@/features/demo/ui/ChannelProfit";
import { PageHead } from "@/features/demo/PageHead";

export const metadata: Metadata = { title: "Untung Riil · Mode Demo Takar" };

export default function Page() {
  return (
    <>
      <PageHead title="Untung Riil per Channel" question="Setelah HPP dan biaya channel, jualan lewat mana yang benar-benar untung? Diurutkan dari untung paling tipis." />
      <div className="rounded-[16px] bg-void-2 p-4 shadow-[inset_0_0_0_1px_var(--color-line)] sm:p-6"><ChannelProfit /></div>
    </>
  );
}
