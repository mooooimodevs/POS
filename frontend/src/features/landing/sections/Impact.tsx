"use client";

import { Reveal } from "../components/Reveal";
import { CountUp } from "../components/CountUp";

const whole = (n: number) => String(Math.round(n));

const STATS = [
  { value: 3, format: whole, label: "Peran dengan hak akses berbeda: gudang, purchasing, dan manajer" },
  { value: 5, format: whole, label: "Status yang dilalui setiap permintaan, dari diajukan sampai diterima" },
  { value: 100, format: (n: number) => `${Math.round(n)}%`, label: "Pergerakan stok tercatat lengkap dengan siapa dan kapan" },
];

export function Impact() {
  return (
    <section id="dampak" aria-labelledby="dampak-title" className="border-y border-line bg-void-2/50 py-20 sm:py-24">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <h2 id="dampak-title" className="text-[17px] leading-6 font-medium text-fg">Dibangun untuk dapur yang dikerjakan banyak orang</h2>
        <dl className="mt-10 grid gap-10 md:grid-cols-3 md:gap-0">
          {STATS.map((s, i) => (
            <Reveal key={s.label} delay={i * 120} className={`flex flex-col md:px-8 ${i === 0 ? "md:pl-0" : "md:border-l md:border-line"}`}>
              <dt className="order-2 mt-3 max-w-[260px] text-[15px] leading-6 text-fg-muted">{s.label}</dt>
              <dd className="order-1 text-[48px] leading-[52px] tracking-[-0.03em] text-fg sm:text-[60px] sm:leading-[64px]">
                <CountUp value={s.value} format={s.format} />
              </dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
