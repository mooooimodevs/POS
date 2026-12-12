"use client";

import { useState } from "react";
import Link from "next/link";
import { PriceToggle, RollingNumber, type Billing } from "../components/PriceToggle";
import { AccordionItem } from "../components/Accordion";
import { COMPARE, CONTACT_EMAIL, PLANS, type Plan } from "../data/pricing";
import { rp } from "@/features/demo/format";

const ROI_SAVED = 500_000;
const usaha = PLANS.find((p) => p.id === "usaha")!;

function PlanCta({ plan }: { plan: Plan }) {
  const cls = `lv-btn mt-6 w-full ${plan.highlight ? "lv-btn-primary" : "lv-btn-ghost"}`;
  if (plan.cta.href === "contact") {
    if (!CONTACT_EMAIL) {
      // TODO(landing-v3): isi CONTACT_EMAIL di data/pricing.ts.
      return (
        <button type="button" disabled className={cls}>
          {plan.cta.label} <span className="lv-label">(kontak menyusul)</span>
        </button>
      );
    }
    return <a href={`mailto:${CONTACT_EMAIL}?subject=Paket%20Mitra%20Arus`} className={cls}>{plan.cta.label}</a>;
  }
  return <Link href={plan.cta.href} className={cls}>{plan.cta.label}</Link>;
}

export function Pricing() {
  const [billing, setBilling] = useState<Billing>("monthly");

  return (
    <section id="harga" aria-labelledby="harga-title" className="lv-on-paper scroll-mt-16 bg-paper py-24 text-ink sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[600px]">
            <h2 id="harga-title" className="lv-h2">Biaya langganan lebih kecil dari kebocoran yang tertutup.</h2>
            <p className="lv-lead mt-5 text-ink-muted">Mulai dari satu audit gratis. Ambil paket bulanan hanya kalau audit menemukan kebocoran.</p>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <PriceToggle value={billing} onChange={setBilling} />
            <p className="lv-label text-ink-muted">Tahunan: paket Usaha {rp(usaha.yearly!)}/bulan</p>
          </div>
        </div>

        <ul className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p) => {
            const price = billing === "monthly" ? p.monthly : p.yearly;
            return (
              <li key={p.id} className={`flex flex-col p-6 ${p.highlight ? "lv-conic" : "rounded-[16px] bg-paper-2 shadow-[inset_0_0_0_1px_var(--color-ink-line)]"}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="lv-h3">{p.name}</h3>
                  {p.highlight ? <span className="lv-label text-primary">Untuk 1 outlet</span> : null}
                </div>
                <p className="mt-2 min-h-[52px] text-[15px] leading-6 text-ink-muted">{p.summary}</p>
                <p className="mt-5 flex items-baseline gap-1.5">
                  {price === null ? (
                    <span className="text-[30px] leading-9 font-medium tracking-[-0.03em]">Hubungi kami</span>
                  ) : (
                    <>
                      <span className="lv-num text-[36px] leading-10 tracking-[-0.03em]">
                        <RollingNumber value={price} format={rp} />
                      </span>
                      <span className="text-[14px] text-ink-muted">{p.unit}</span>
                    </>
                  )}
                </p>
                <p className="lv-label mt-1 min-h-[18px] text-ink-muted">
                  {p.id === "usaha" && billing === "yearly" ? `ditagih ${rp(usaha.yearly! * 12)} per tahun` : p.id === "cabang" ? "harga sama bulanan atau tahunan" : ""}
                </p>
                <ul className="mt-6 flex flex-col gap-2.5 border-t border-ink-line pt-5 text-[15px] leading-6">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2.5">
                      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="mt-1 shrink-0 text-primary"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <PlanCta plan={p} />
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-8 flex flex-col gap-2 md:flex-row md:items-baseline md:justify-between">
          <p className="text-[16px] leading-[26px]">
            Contoh: kalau kebocoran yang tertutup <span className="lv-num">Rp500 rb</span> per bulan, itu sama dengan <span className="lv-num">{Math.floor(ROI_SAVED / usaha.monthly!)}×</span> biaya paket Usaha.
          </p>
          <p className="text-[14px] leading-5 text-ink-muted">Harga ilustrasi untuk prototipe. Belum ada pembayaran sungguhan.</p>
        </div>

        <div className="mt-10 border-t border-ink-line">
          <AccordionItem title="Bandingkan semua fitur" tone="paper">
            <div className="lv-no-scrollbar -mx-1 overflow-x-auto px-1">
              <table className="w-full min-w-[640px] text-left text-[14px] leading-5 text-ink">
                <thead>
                  <tr className="border-b border-ink-line">
                    <th scope="col" className="py-3 pr-4 font-medium">Fitur</th>
                    {PLANS.map((p) => (
                      <th key={p.id} scope="col" className="py-3 pr-4 font-medium">{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((row) => (
                    <tr key={row.feature} className="border-b border-ink-line last:border-0">
                      <th scope="row" className="py-3 pr-4 font-normal">{row.feature}</th>
                      {PLANS.map((p) => {
                        const v = row.values[p.id];
                        return (
                          <td key={p.id} className="py-3 pr-4 text-ink-muted">
                            {v === true ? <span className="text-ink">Ada</span> : v === false ? "Tidak" : v}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AccordionItem>
        </div>
      </div>
    </section>
  );
}
