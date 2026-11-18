"use client";

import { useState } from "react";
import Link from "next/link";
import { LEAKS, totalLeakMonthly, type Leak } from "../data";
import { rp, rpShort, pct } from "../format";

const PAGE_LABEL: Record<NonNullable<Leak["page"]>, string> = {
  "radar-shift": "Buka Radar Shift",
  "untung-riil": "Buka Untung Riil",
  "cek-promo": "Buka Cek Promo",
  "papan-basi": "Buka Papan Basi",
};

/** Tile shade grows with share of total, from void-2 toward primary. */
function shade(share: number) {
  const mix = Math.round(12 + share * 120);
  return `color-mix(in oklab, var(--color-primary) ${Math.min(mix, 58)}%, var(--color-void-2))`;
}

function Tile({ leak, selected, interactive, onSelect }: { leak: Leak; selected: boolean; interactive: boolean; onSelect: () => void }) {
  const share = leak.amount / totalLeakMonthly;
  const body = (
    <>
      <span className="block text-[13px] leading-[18px] text-fg">{leak.title}</span>
      <span className="lv-num mt-auto block pt-3 text-[14px] leading-5 whitespace-nowrap text-fg sm:text-[17px]">{rpShort(leak.amount)}</span>
      <span className="lv-num block text-[12px] leading-4 text-fg">{pct(share)}<span className="max-sm:hidden"> dari total</span></span>
    </>
  );
  const cls = `flex min-h-[96px] min-w-0 flex-col rounded-[10px] p-3 text-left transition-[box-shadow] duration-150 ${
    selected ? "shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : "shadow-[inset_0_0_0_1px_var(--color-line)]"
  }`;
  const style = { background: shade(share), flexGrow: leak.amount };
  if (!interactive) return <div className={cls} style={style}>{body}</div>;
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect} className={`${cls} hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)]`} style={style}>
      {body}
    </button>
  );
}

export function LeakMap({ interactive = true, compact = false }: { interactive?: boolean; compact?: boolean }) {
  const [selectedId, setSelectedId] = useState(LEAKS[0]?.id ?? "");
  const selected = LEAKS.find((l) => l.id === selectedId) ?? LEAKS[0];
  const top = LEAKS.slice(0, 2);
  const rest = LEAKS.slice(2);
  const topSum = top.reduce((s, l) => s + l.amount, 0);
  const restSum = rest.reduce((s, l) => s + l.amount, 0);

  return (
    <div className={compact ? "flex h-full flex-col" : "grid gap-5 lg:grid-cols-[1fr_320px]"}>
      <div className={compact ? "flex flex-1 flex-col" : ""}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] leading-[18px] text-fg-muted">Bocor bulan ini</p>
          <p className="lv-num text-[13px] leading-[18px] text-fg-muted">5 sumber</p>
        </div>
        <p className="lv-num mt-1 text-[28px] leading-[34px] tracking-[-0.02em] text-fg sm:text-[34px] sm:leading-[40px]">{rp(totalLeakMonthly)}</p>
        <div className={`mt-4 flex flex-col gap-1.5 ${compact ? "min-h-[240px] flex-1" : "h-[300px] sm:h-[340px]"}`}>
          <div className="flex min-h-0 gap-1.5" style={{ flexGrow: topSum }}>
            {top.map((l) => (
              <Tile key={l.id} leak={l} selected={interactive && l.id === selectedId} interactive={interactive} onSelect={() => setSelectedId(l.id)} />
            ))}
          </div>
          <div className="flex min-h-0 gap-1.5" style={{ flexGrow: restSum }}>
            {rest.map((l) => (
              <Tile key={l.id} leak={l} selected={interactive && l.id === selectedId} interactive={interactive} onSelect={() => setSelectedId(l.id)} />
            ))}
          </div>
        </div>
      </div>

      {!compact && selected ? (
        <aside aria-live="polite" className="rounded-[16px] bg-void-2 p-5 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="text-[13px] leading-[18px] text-fg-muted">{selected.where}</p>
          <h3 className="mt-1 text-[18px] leading-6 font-medium tracking-[-0.01em] text-fg">{selected.title}</h3>
          <p className="lv-num mt-3 text-[22px] leading-7 text-fg">{rp(selected.amount)}<span className="text-[13px] text-fg-muted"> / bulan</span></p>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-[13px] leading-[18px] text-fg-muted">Cara menambal</p>
            <p className="mt-1 text-[15px] leading-6 text-fg">{selected.action}</p>
            <p className="lv-num mt-3 text-[13px] leading-[18px] text-accent">Bisa kembali sekitar {rpShort(selected.amount * selected.recoverRate)} / bulan</p>
          </div>
          {selected.page ? (
            <Link href={`/demo/${selected.page}`} className="lv-btn lv-btn-ghost mt-5 w-full">
              {PAGE_LABEL[selected.page]}
            </Link>
          ) : (
            <p className="mt-5 text-[13px] leading-[18px] text-fg-muted">Belum ada halaman detail untuk porsi di Mode Demo.</p>
          )}
        </aside>
      ) : null}
    </div>
  );
}
