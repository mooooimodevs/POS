import type { Metadata } from "next";
import Link from "next/link";
import { ArusLogo } from "@/features/landing/components/ArusLogo";
import { DemoTabs } from "@/features/demo/DemoTabs";
import { DEMO_OUTLET } from "@/features/demo/data";

export const metadata: Metadata = {
  title: "Mode Demo Arus",
  description: "Coba dashboard Arus dengan data contoh satu warung.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="demo-app min-h-dvh">
      <a href="#isi" className="sr-only-focusable lv-btn lv-btn-primary absolute top-2 left-2 z-50">Lewati ke isi</a>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="Arus, ke beranda" className="flex min-h-11 items-center text-fg"><ArusLogo size={24} /></Link>
            <span className="lv-label text-fg-muted">{DEMO_OUTLET.name} · {DEMO_OUTLET.period}</span>
          </div>
          <p className="lv-label rounded-[8px] bg-void-3 px-2.5 py-1 text-fg-muted">Mode Demo, semua angka data contoh</p>
        </div>
      </header>
      <div className="mx-auto max-w-[1200px] px-4 pt-4 sm:px-6">
        <DemoTabs />
      </div>
      <main id="isi" className="mx-auto max-w-[1200px] px-4 pt-8 pb-16 sm:px-6">{children}</main>
    </div>
  );
}
