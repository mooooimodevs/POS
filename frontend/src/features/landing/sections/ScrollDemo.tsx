"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useMotionPrefs } from "../components/MotionPrefs";
import { ArusMark } from "../components/ArusLogo";
import { ShiftRadar } from "@/features/demo/ui/ShiftRadar";
import {
  CHANNELS,
  DAYS,
  DEMO_OUTLET,
  LEAKS,
  PRODUCTION,
  PROMOS,
  SHIFT_GAPS,
  STOCK,
  cashGapMonthly,
  channelProfit,
  promoResult,
  recoverableMonthly,
  totalLeakMonthly,
} from "@/features/demo/data";
import { pct, rp, rpShort } from "@/features/demo/format";

/*
  Scroll-driven dashboard demo. The section pins while the reader scrolls
  through five screens of the Mode Demo dataset. Inside each screen the scroll
  first draws the chart, then highlights the finding in chart and table.
  Every number below comes from @/features/demo/data, the labelled sample dataset.
  Reduced motion or the page-level pause: no pin, all screens stacked and
  fully drawn.
*/

type Frame = { draw: number; focus: boolean; t: number };

type Step = {
  id: string;
  tab: string;
  question: string;
  chartTitle: string;
  read: string;
  finding: string;
  action: string;
  chart: (f: Frame) => ReactNode;
  table: (f: Frame) => ReactNode;
};

/* ---------- Derived figures, computed from the dataset ---------- */

const WEEKDAY_COUNT = [3, 4, 4, 4, 4, 4, 3];
const night = SHIFT_GAPS[2]!.map(Math.abs);
const nightMonthly = night.reduce((s, v, i) => s + v * (WEEKDAY_COUNT[i] ?? 0), 0);
const fri = night[4]!;
const sat = night[5]!;
const otherNights = night.filter((_, i) => i !== 4 && i !== 5);
const otherAvg = otherNights.reduce((s, v) => s + v, 0) / otherNights.length;
const nightRatio = Math.floor(Math.min(fri, sat) / otherAvg);

const top2Share = (LEAKS[0]!.amount + LEAKS[1]!.amount) / totalLeakMonthly;

const dineIn = channelProfit(CHANNELS.find((c) => c.id === "dine-in")!);
const antarCh = CHANNELS.find((c) => c.id === "antar")!;
const antar = channelProfit(antarCh);

const promoRows = PROMOS.map((p) => ({ p, r: promoResult(p) }));
const worstPromo = [...promoRows].sort((a, b) => a.r.delta - b.r.delta)[0]!;
const gainers = promoRows.filter((x) => x.r.delta > 0);

const nasi = PRODUCTION[0]!;
const riskiest = [...STOCK].sort((a, b) => b.valueAtRisk - a.valueAtRisk)[0]!;

/* ---------- Small chart primitives ---------- */

const ease = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

function Bar({ ratio, draw, className, style }: { ratio: number; draw: number; className: string; style?: React.CSSProperties }) {
  return (
    <span
      aria-hidden
      data-bar
      className={`absolute inset-y-0 left-0 w-full origin-left rounded-[3px] ${className}`}
      style={{ transform: `scaleX(${Math.max(ratio * draw, 0.002)})`, ...style }}
    />
  );
}

function Legend({ items }: { items: { label: string; swatch: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-4 text-fg-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-[2px] ${i.swatch}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function Row({ label, value, dim, children }: { label: string; value: string; dim: boolean; children: ReactNode }) {
  return (
    <div className={`grid grid-cols-[minmax(110px,32%)_1fr_auto] items-center gap-3 ${dim ? "lv-dim" : ""}`}>
      <span className="truncate text-[13px] leading-[18px] text-fg">{label}</span>
      <span className="relative h-3.5 lg:h-5">{children}</span>
      <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg">{value}</span>
    </div>
  );
}

function Table({ caption, head, rows, hi, hideOnPhone = [] }: { caption: string; head: string[]; rows: ReactNode[][]; hi: number | null; hideOnPhone?: number[] }) {
  const hide = (i: number) => (hideOnPhone.includes(i) ? "hidden sm:table-cell" : "");
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-line">
          {head.map((h, i) => (
            <th key={h} scope="col" className={`lv-label py-2 pr-3 font-normal text-fg-muted last:pr-0 last:text-right ${hide(i)}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => {
          const on = hi === ri;
          return (
            <tr key={ri} className={`border-b border-line transition-colors duration-200 last:border-0 ${on ? "bg-[color-mix(in_oklab,var(--color-primary)_9%,var(--color-void))]" : ""}`}>
              {r.map((c, ci) => (
                <td key={ci} className={`py-2 pr-3 align-top text-[13px] leading-[18px] text-fg last:pr-0 last:text-right last:whitespace-nowrap ${ci === 0 && on ? "font-semibold" : ""} ${hide(ci)}`}>
                  {c}
                  {ci === 0 && on ? <span className="sr-only"> (temuan utama)</span> : null}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------- The five screens ---------- */

const leakMax = Math.max(...LEAKS.map((l) => l.amount));
const nightMax = Math.max(...night);
const promoMax = Math.max(...promoRows.flatMap(({ r }) => [r.withPromo, r.without]));
const prodMax = Math.max(...PRODUCTION.map((p) => Math.max(p.madeLast, p.suggest)));

const STEPS: Step[] = [
  {
    id: "ringkasan",
    tab: "Ringkasan",
    question: "Ke mana untung bulan ini bocor?",
    chartTitle: "Kebocoran per bulan, dari yang terbesar",
    read: `Tiap batang adalah satu kebocoran yang ditemukan dari catatan kasir, stok, dan aplikasi pesan-antar. Totalnya ${rp(totalLeakMonthly)} sebulan.`,
    finding: `Dua yang teratas sudah ${pct(top2Share)} dari total. Bagian biru tua tiap batang adalah perkiraan yang bisa kembali kalau langkahnya dijalankan: ${rpShort(recoverableMonthly)} sebulan.`,
    action: LEAKS[0]!.action,
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Bisa kembali", swatch: "bg-primary" }, { label: "Sisa bocor", swatch: "bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" }]} />
        <div className="space-y-2.5">
          {LEAKS.map((l, i) => (
            <Row key={l.id} label={l.title} value={rpShort(l.amount)} dim={focus && i > 1}>
              <Bar ratio={l.amount / leakMax} draw={draw} className="bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" />
              <Bar ratio={(l.amount * l.recoverRate) / leakMax} draw={draw} className="bg-primary" />
            </Row>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Kebocoran, langkah menambal, dan perkiraan yang bisa kembali per bulan"
        head={["Kebocoran", "Langkah", "Bisa kembali"]}
        hi={focus ? 0 : null}
        hideOnPhone={[1]}
        rows={LEAKS.slice(0, 4).map((l) => [l.title, l.action, <span key="v" className="lv-num">{rpShort(l.amount * l.recoverRate)}</span>])}
      />
    ),
  },
  {
    id: "radar-shift",
    tab: "Radar Shift",
    question: "Shift mana yang kasnya sering kurang?",
    chartTitle: "Rata-rata kas kurang di shift malam, per hari",
    read: "Batang menunjukkan rata-rata uang kurang saat tutup kas shift malam. Tabel di bawah memecahnya ke semua shift, dalam ribu rupiah.",
    finding: `Jumat dan Sabtu malam kurang ${rp(fri)} dan ${rp(sat)} per shift, lebih dari ${nightRatio} kali malam lain. Shift malam menyumbang ${pct(nightMonthly / cashGapMonthly)} dari ${rp(cashGapMonthly)} selisih bulan ini.`,
    action: LEAKS.find((l) => l.id === "kas")!.action,
    chart: ({ draw, focus }) => (
      <div className="flex h-[132px] items-end gap-2 sm:h-[160px]" role="presentation">
        {night.map((v, i) => {
          const hot = i === 4 || i === 5;
          return (
            <div key={DAYS[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className={`lv-num text-[11px] leading-4 transition-opacity duration-200 ${focus && hot ? "font-semibold text-loss" : "text-fg-muted"} ${draw < 0.95 ? "opacity-0" : ""}`}>
                {Math.round(v / 1000)}rb
              </span>
              <span className="relative w-full flex-1">
                <span
                  aria-hidden
                  className={`absolute inset-x-0 bottom-0 h-full origin-bottom rounded-t-[3px] transition-colors duration-200 ${focus ? (hot ? "bg-loss" : "bg-chart-muted") : "bg-primary"}`}
                  style={{ transform: `scaleY(${Math.max((v / nightMax) * draw, 0.01)})` }}
                />
              </span>
              <span className={`lv-label ${focus && hot ? "font-semibold text-fg" : "text-fg-muted"}`}>{DAYS[i]}</span>
            </div>
          );
        })}
      </div>
    ),
    table: () => <ShiftRadar compact />,
  },
  {
    id: "untung-riil",
    tab: "Untung Riil",
    question: "Channel mana yang untungnya paling tipis?",
    chartTitle: "Dari tiap Rp100 omzet, berapa yang jadi untung",
    read: "Tiap batang dibagi tiga: bahan baku (HPP), biaya channel seperti komisi dan MDR, lalu sisa untung. Lebarnya sama supaya margin bisa dibandingkan.",
    finding: `Pesan-antar menghasilkan omzet ${rpShort(antarCh.revenue)}, tapi komisi 20% memotong ${rpShort(antar.fee)}. Marginnya ${pct(antar.margin)}, sementara makan di tempat ${pct(dineIn.margin)}.`,
    action: LEAKS.find((l) => l.id === "komisi")!.action,
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "HPP", swatch: "bg-chart-muted" }, { label: "Biaya channel", swatch: "bg-loss" }, { label: "Untung", swatch: "bg-primary" }]} />
        <div className="space-y-2.5">
          {CHANNELS.map((c) => {
            const r = channelProfit(c);
            const a = c.cogsRate;
            const b = c.feeRate;
            return (
              <Row key={c.id} label={c.name} value={pct(r.margin)} dim={focus && c.id !== "antar"}>
                <span aria-hidden data-bar className="absolute inset-0 flex origin-left overflow-hidden rounded-[3px]" style={{ transform: `scaleX(${Math.max(draw, 0.002)})` }}>
                  <span className="h-full bg-chart-muted" style={{ width: `${a * 100}%` }} />
                  <span className="h-full bg-loss" style={{ width: `${b * 100}%` }} />
                  <span className="h-full flex-1 bg-primary" />
                </span>
              </Row>
            );
          })}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Omzet, biaya channel, untung, dan margin per channel penjualan"
        head={["Channel", "Omzet", "Biaya", "Untung"]}
        hi={focus ? CHANNELS.findIndex((c) => c.id === "antar") : null}
        hideOnPhone={[2]}
        rows={CHANNELS.map((c) => {
          const r = channelProfit(c);
          return [c.name, <span key="o" className="lv-num">{rpShort(c.revenue)}</span>, <span key="b" className="lv-num">{c.feeLabel}</span>, <span key="u" className="lv-num">{rpShort(r.profit)}</span>];
        })}
      />
    ),
  },
  {
    id: "cek-promo",
    tab: "Cek Promo",
    question: "Promo mana yang ramai tapi malah rugi?",
    chartTitle: "Untung sebulan dari menu itu, tanpa dan dengan promo",
    read: "Batang abu adalah untung menu itu sebulan sebelum promo. Batang kedua adalah untung saat promo jalan, setelah harga turun dan penjualan naik.",
    finding: `Penjualan naik di ketiga promo, tapi hanya ${gainers.map((g) => g.p.name).join(", ")} yang menambah untung. ${worstPromo.p.name} rugi ${rp(-worstPromo.r.delta)} sebulan meski terjual ${worstPromo.p.soldPromo - worstPromo.p.soldBefore} lebih banyak.`,
    action: LEAKS.find((l) => l.id === "promo")!.action,
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Tanpa promo", swatch: "bg-chart-muted" }, { label: "Promo, untung naik", swatch: "bg-primary" }, { label: "Promo, untung turun", swatch: "bg-loss" }]} />
        <div className="space-y-2 sm:space-y-3">
          {promoRows.map(({ p, r }) => (
            <div key={p.id} className={focus && p.id !== worstPromo.p.id ? "lv-dim" : ""}>
              <p className="mb-1 truncate text-[13px] leading-[18px] text-fg">{p.name}</p>
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="relative h-2.5"><Bar ratio={r.without / promoMax} draw={draw} className="bg-chart-muted" /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg-muted">{rpShort(r.without)}</span>
                <span className="relative h-2.5"><Bar ratio={r.withPromo / promoMax} draw={draw} className={r.delta < 0 ? "bg-loss" : "bg-primary"} /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg">{rpShort(r.withPromo)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Penjualan sebelum dan saat promo, untung per porsi, dan selisih untung per bulan"
        head={["Promo", "Terjual", "Untung/porsi", "Selisih/bln"]}
        hi={focus ? promoRows.findIndex((x) => x.p.id === worstPromo.p.id) : null}
        hideOnPhone={[2]}
        rows={promoRows.map(({ p, r }) => [
          p.name,
          <span key="t" className="lv-num">{p.soldBefore} → {p.soldPromo}</span>,
          <span key="u" className="lv-num">{rp(r.perUnit)}</span>,
          <span key="d" className={`lv-num ${r.delta < 0 ? "text-loss" : ""}`}>{r.delta < 0 ? "rugi " : "naik "}{rp(Math.abs(r.delta))}</span>,
        ])}
      />
    ),
  },
  {
    id: "papan-basi",
    tab: "Papan Basi",
    question: "Besok masak berapa, dan bahan apa yang hampir basi?",
    chartTitle: "Porsi dimasak Selasa lalu dan saran untuk besok",
    read: "Saran produksi dihitung dari rata-rata penjualan empat Selasa terakhir, ditambah sedikit cadangan. Tabel di bawah adalah stok yang harus terpakai dulu.",
    finding: `Selasa lalu ${nasi.menu.toLowerCase()} dimasak ${nasi.madeLast} porsi, padahal rata-rata terjual ${nasi.avgSold}. Saran besok ${nasi.suggest}. ${riskiest.name} ${riskiest.left} senilai ${rp(riskiest.valueAtRisk)} harus terpakai besok.`,
    action: LEAKS.find((l) => l.id === "basi")!.action,
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Dimasak Selasa lalu", swatch: "bg-chart-muted" }, { label: "Saran besok", swatch: "bg-primary" }]} />
        <div className="space-y-2 sm:space-y-3">
          {PRODUCTION.map((p, i) => (
            <div key={p.id} className={focus && i > 0 ? "lv-dim" : ""}>
              <p className="mb-1 text-[13px] leading-[18px] text-fg">{p.menu}</p>
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="relative h-2.5"><Bar ratio={p.madeLast / prodMax} draw={draw} className="bg-chart-muted" /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg-muted">{p.madeLast} porsi</span>
                <span className="relative h-2.5"><Bar ratio={p.suggest / prodMax} draw={draw} className="bg-primary" /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg">{p.suggest} porsi</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Stok yang hampir basi: sisa, batas pakai, dan nilai yang berisiko"
        head={["Bahan", "Sisa", "Pakai paling lambat", "Nilai"]}
        hi={focus ? STOCK.findIndex((s) => s.id === riskiest.id) : null}
        hideOnPhone={[1]}
        rows={STOCK.map((s) => [
          s.name,
          s.left,
          s.daysLeft === 0 ? "Hari ini" : s.daysLeft === 1 ? "Besok" : `${s.daysLeft} hari lagi`,
          <span key="v" className="lv-num">{rp(s.valueAtRisk)}</span>,
        ])}
      />
    ),
  },
];

const N = STEPS.length;

/* ---------- Dashboard panel ---------- */

function Panel({ step, frame, tabs, stacked = false }: { step: Step; frame: Frame; tabs?: ReactNode; stacked?: boolean }) {
  const tableTurn = !stacked && frame.t >= 0.72;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--radius-frame)] bg-void shadow-[inset_0_0_0_1px_var(--color-line-strong),0_1px_2px_rgba(11,18,32,0.06),0_12px_32px_-16px_rgba(11,18,32,0.18)]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <p className="min-w-0 truncate text-[13px] leading-[18px] text-fg-muted">
          <span className="inline-flex items-center gap-1.5 align-middle font-semibold text-fg"><ArusMark size={16} />Arus</span>
          <span className="hidden sm:inline"> · {DEMO_OUTLET.name} · {DEMO_OUTLET.period}</span>
        </p>
        <p className="lv-label shrink-0 rounded-[6px] bg-void-3 px-2 py-0.5 text-fg-muted">Data contoh</p>
      </div>
      {tabs}
      {/* Phones and short laptops cannot fit chart and table at once: the chart
          runs first, the table takes over for the last part of the screen. */}
      <div key={step.id} className="lv-step-in grid min-h-0 flex-1 content-start gap-4 overflow-hidden p-4 sm:p-5 lg:gap-6 lg:p-6">
        <figure className={`min-w-0 ${tableTurn ? "max-lg:hidden" : ""}`} role="img" aria-label={`${step.chartTitle}. ${step.read} ${step.finding}`}>
          <figcaption className="mb-3 text-[14px] leading-5 font-medium text-fg">{step.chartTitle}</figcaption>
          <div aria-hidden>{step.chart(frame)}</div>
        </figure>
        <div className={`min-w-0 lg:border-t lg:border-line lg:pt-5 ${tableTurn ? "" : "max-lg:hidden"}`}>
          <p className="mb-1 text-[14px] leading-5 font-medium text-fg">Rinciannya</p>
          {step.table(frame)}
        </div>
      </div>
    </div>
  );
}

function Narrative({ step, index, frame, compact = false }: { step: Step; index: number; frame: Frame; compact?: boolean }) {
  return (
    <div key={step.id} className="lv-step-in">
      <p className="lv-label text-fg-muted">{index + 1} dari {N} · {step.tab}</p>
      <h3 className={`mt-2 text-fg ${compact ? "text-[19px] leading-6 font-medium tracking-[-0.02em]" : "lv-h3"}`}>{step.question}</h3>
      <p className={`mt-3 text-fg-muted ${compact ? "hidden" : "text-[16px] leading-[26px]"}`}>{step.read}</p>
      <p className={`mt-3 text-fg transition-opacity duration-200 ${compact ? "text-[14px] leading-[21px]" : "text-[16px] leading-[26px]"} ${frame.focus ? "" : "opacity-0"}`} aria-hidden={!frame.focus}>
        {step.finding}
      </p>
      {!compact ? (
        <div className={`mt-5 rounded-[12px] bg-void-2 p-4 shadow-[inset_0_0_0_1px_var(--color-line)] transition-opacity duration-200 ${frame.focus ? "" : "opacity-0"}`} aria-hidden={!frame.focus}>
          <p className="lv-label text-fg-muted">Langkah yang disarankan</p>
          <p className="mt-1 text-[15px] leading-6 text-fg">{step.action}</p>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Section ---------- */

function Header() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
      <div className="max-w-[720px]">
        <h2 id="demo-title" className="lv-h2 text-fg">Gulir untuk melihat isi dashboard Arus.</h2>
        <p className="lv-lead mt-5 text-fg-muted">
          Lima layar Mode Demo dengan data satu warung contoh, {DEMO_OUTLET.period}. Tiap layar menjawab satu pertanyaan lewat grafik, tabel rincian, dan penjelasan artinya untuk usaha.
        </p>
      </div>
    </div>
  );
}

export function ScrollDemo() {
  const { paused } = useMotionPrefs();
  return (
    <section id="demo" aria-labelledby="demo-title" className="scroll-mt-20 pt-24 sm:pt-32">
      <Header />
      {paused ? <Stacked /> : <Pinned />}
    </section>
  );
}

function Stacked() {
  const full: Frame = { draw: 1, focus: true, t: 1 };
  return (
    <div className="mx-auto mt-12 max-w-[1240px] space-y-16 px-4 pb-24 sm:px-6 sm:pb-32">
      {STEPS.map((s, i) => (
        <div key={s.id} className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10">
          <Narrative step={s} index={i} frame={full} />
          <Panel step={s} frame={full} stacked />
        </div>
      ))}
      <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo sendiri</Link>
    </div>
  );
}

const LEAD = 0.35; // progress starts when the track top is 35% from the viewport top

function Pinned() {
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: [`start ${LEAD * 100}%`, "end end"] });
  // Server HTML shows the first screen fully drawn; the client syncs on mount.
  const [p, setP] = useState<number | null>(null);
  const sync = (v: number) => setP(Math.round(v * 400) / 400);
  useMotionValueEvent(scrollYProgress, "change", sync);
  useEffect(() => {
    const id = requestAnimationFrame(() => sync(scrollYProgress.get()));
    return () => cancelAnimationFrame(id);
  }, [scrollYProgress]);

  const raw = p === null ? 0.7 / N : Math.min(Math.max(p, 0), 0.9999);
  const index = Math.floor(raw * N);
  const t = raw * N - index;
  const frame: Frame = { draw: ease(t / 0.4), focus: t >= 0.45, t };
  const step = STEPS[index]!;

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const vh = window.innerHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const y0 = top - LEAD * vh;
    const y1 = top + el.offsetHeight - vh;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: y0 + ((i + 0.6) / N) * (y1 - y0), behavior: smooth ? "smooth" : "auto" });
  };

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const btn = el?.querySelectorAll("button")[index];
    if (!el || !btn) return;
    const left = btn.offsetLeft - (el.clientWidth - btn.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(left, 0) });
  }, [index]);

  const tabs = (
    <div ref={strip} className="lv-no-scrollbar overflow-x-auto border-b border-line px-2">
      <ul className="flex min-w-max">
        {STEPS.map((s, i) => {
          const on = i === index;
          const fill = i < index ? 1 : on ? t : 0;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-current={on ? "step" : undefined}
                className={`relative flex min-h-11 cursor-pointer items-center px-3 text-[14px] transition-colors ${on ? "font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
              >
                {s.tab}
                <span aria-hidden className="absolute inset-x-3 bottom-0 h-[2px] bg-line" />
                <span aria-hidden className="absolute inset-x-3 bottom-0 h-[2px] origin-left bg-primary" style={{ transform: `scaleX(${fill})` }} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div ref={track} className="relative mt-10" style={{ height: `calc(100dvh + ${N * 90}vh)` }}>
      <div className="sticky top-16 h-[calc(100dvh-4rem)]">
        <div className="mx-auto flex h-full max-w-[1240px] flex-col gap-4 px-4 py-4 sm:px-6 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10 lg:py-8">
          <div className="flex shrink-0 flex-col">
            <div className="lg:hidden">
              <Narrative step={step} index={index} frame={frame} compact />
            </div>
            <div className="hidden lg:block">
              <Narrative step={step} index={index} frame={frame} />
            </div>
            <div className="mt-auto hidden flex-wrap items-center gap-3 pt-6 lg:flex">
              <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo sendiri</Link>
              <a href="#fitur" className="lv-btn lv-btn-ghost">Lewati demo</a>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <Panel step={step} frame={frame} tabs={tabs} />
          </div>
          <div className="flex shrink-0 items-center justify-between gap-3 lg:hidden">
            <a href="#fitur" className="lv-link flex min-h-11 items-center text-[14px]">Lewati demo</a>
            <Link href="/demo" className="lv-link flex min-h-11 items-center text-[14px]">Coba sendiri</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
