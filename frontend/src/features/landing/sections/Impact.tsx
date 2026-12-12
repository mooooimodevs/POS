"use client";

import { CountUp } from "../components/CountUp";
import { LEAKS, recoverableMonthly, totalLeakMonthly, DEMO_OUTLET } from "@/features/demo/data";
import { rpShort } from "@/features/demo/format";

const STATS = [
  { value: totalLeakMonthly, format: rpShort, label: "Total kebocoran per bulan" },
  { value: recoverableMonthly, format: rpShort, label: "Perkiraan yang bisa kembali kalau semua langkah dijalankan" },
  { value: LEAKS.length, format: (n: number) => String(Math.round(n)), label: "Jenis kebocoran yang ditemukan" },
];

export function Impact() {
  return (
    <section id="dampak" aria-labelledby="dampak-title" className="border-y border-line bg-void-2/50 py-20 sm:py-24">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="dampak-title" className="text-[17px] leading-6 font-medium text-fg">Hasil di {DEMO_OUTLET.name.toLowerCase()}, {DEMO_OUTLET.period}</h2>
          <p className="lv-label rounded-[6px] bg-void-3 px-2 py-0.5 text-fg-muted">Simulasi data demo</p>
        </div>
        <dl className="mt-10 grid gap-10 md:grid-cols-3 md:gap-0">
          {STATS.map((s, i) => (
            <div key={s.label} className={`flex flex-col md:px-8 ${i === 0 ? "md:pl-0" : "md:border-l md:border-line"}`}>
              <dt className="order-2 mt-3 max-w-[260px] text-[15px] leading-6 text-fg-muted">{s.label}</dt>
              <dd className="order-1 text-[48px] leading-[52px] tracking-[-0.03em] text-fg sm:text-[60px] sm:leading-[64px]">
                <CountUp value={s.value} format={s.format} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
