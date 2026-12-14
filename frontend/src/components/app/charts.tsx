"use client";

import { useState } from "react";
import { rpShort } from "@/features/demo/format";

export type Datum = { label: string; value: number; display: string; note?: string };

/** Round up to a readable axis maximum: 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function SrTable({ caption, head, data }: { caption: string; head: [string, string]; data: Datum[] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead>
      <tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{d.display}</td></tr>)}</tbody>
    </table>
  );
}

/**
 * Vertical bars over time, one series. Hover or focus a bar for its value.
 * `unit` picks the gridline format: rupiah or a plain count.
 */
export function BarChart({ data, caption, head, unit, labelEvery = 1, height = 200 }: {
  data: Datum[]; caption: string; head: [string, string]; unit: "rp" | "jumlah"; labelEvery?: number; height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const fmt = (v: number) => (unit === "rp" ? (v === 0 ? "0" : rpShort(v)) : v.toLocaleString("id-ID"));
  const tickLabels = [max, max / 2, 0].map(fmt);
  const empty = data.every((d) => d.value === 0);

  return (
    <figure className="relative">
      <div aria-hidden="true" className="relative pl-12" style={{ height }}>
        {[1, 0.5, 0].map((f, i) => (
          <div key={f} className="absolute right-0 left-12 border-t border-dashed border-line" style={{ top: `${(1 - f) * 100}%` }}>
            <span className="absolute -top-2.5 -left-12 w-10 text-right text-[11px] leading-4 text-fg-muted tabular-nums">{tickLabels[i]}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-12 flex items-end gap-[2px] border-b border-line-strong">
          {data.map((d, i) => (
            <button
              key={d.label}
              type="button"
              tabIndex={0}
              aria-label={`${d.label}: ${d.display}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="group relative flex h-full flex-1 cursor-default items-end justify-center"
            >
              <span
                className={`w-full max-w-[28px] rounded-t-[4px] transition-colors ${hover === i ? "bg-primary-hover" : "bg-primary"}`}
                style={{ height: `${Math.max((d.value / max) * 100, d.value > 0 ? 1.5 : 0)}%` }}
              />
            </button>
          ))}
        </div>
        {hover !== null && data[hover] && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-[8px] bg-fg px-2.5 py-1.5 text-[12px] leading-4 whitespace-nowrap text-white shadow-lg"
            style={{ left: `calc(3rem + (100% - 3rem) * ${(hover + 0.5) / data.length})`, bottom: `calc(${(data[hover]!.value / max) * 100}% + 8px)` }}
          >
            <span className="block font-semibold tabular-nums">{data[hover]!.display}</span>
            <span className="block opacity-80">{data[hover]!.label}{data[hover]!.note ? ` · ${data[hover]!.note}` : ""}</span>
          </div>
        )}
        {empty && <p className="absolute inset-0 left-12 grid place-items-center text-[13px] text-fg-muted">Belum ada data di periode ini.</p>}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-[2px] pl-12">
        {data.map((d, i) => (
          <span key={d.label} className="flex-1 text-center text-[11px] leading-4 text-fg-muted">{i % labelEvery === 0 || i === data.length - 1 ? d.label : ""}</span>
        ))}
      </div>
      <SrTable caption={caption} head={head} data={data} />
    </figure>
  );
}

/**
 * Horizontal bars for comparing categories. Optional limit: bars past it turn the
 * alert colour and say so in text, so the state never rests on colour alone.
 */
export function HBarChart({ data, caption, head, limit, limitLabel, max: fixedMax }: {
  data: Datum[]; caption: string; head: [string, string]; limit?: number; limitLabel?: string; max?: number;
}) {
  const max = fixedMax ?? niceMax(Math.max(...data.map((d) => d.value), limit ?? 0));
  if (data.length === 0) return <p className="text-[14px] text-fg-muted">Belum ada data.</p>;
  return (
    <figure>
      <ul aria-hidden="true" className="grid gap-3">
        {data.map((d) => {
          const over = limit !== undefined && d.value > limit;
          return (
            <li key={d.label} className="grid grid-cols-[minmax(96px,34%)_1fr_auto] items-center gap-3" title={`${d.label}: ${d.display}`}>
              <span className="truncate text-[13px] leading-5">{d.label}</span>
              <span className="relative h-2.5 rounded-[4px] bg-void-3">
                <span className={`absolute inset-y-0 left-0 rounded-[4px] ${over ? "bg-loss" : "bg-primary"}`} style={{ width: `${Math.min(d.value / max, 1) * 100}%` }} />
                {limit !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-fg" style={{ left: `${(limit / max) * 100}%` }} />}
              </span>
              <span className={`min-w-[64px] text-right text-[13px] leading-5 tabular-nums ${over ? "font-semibold text-loss" : ""}`}>{d.display}</span>
            </li>
          );
        })}
      </ul>
      {limit !== undefined && limitLabel && (
        <p aria-hidden="true" className="mt-3 flex items-center gap-2 text-[12px] leading-4 text-fg-muted">
          <span className="inline-block h-3 w-0.5 bg-fg" />{limitLabel}
        </p>
      )}
      <SrTable caption={caption} head={head} data={data} />
    </figure>
  );
}
