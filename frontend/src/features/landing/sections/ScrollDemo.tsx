"use client";

import { Reveal } from "../components/Reveal";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useMotionPrefs } from "../components/MotionPrefs";
import { LogoMark } from "../components/Logo";
import { pct, rp } from "@/features/demo/format";
import { FOOD_COST_LIMIT, ITEMS, MENUS, OUTLET, PRICES, PRS, RECEIPTS } from "../data/showcase";

/*
  Scroll-driven product tour. The section pins while the reader scrolls
  through five Takar screens. Inside each screen the scroll first draws
  the chart, then highlights the finding in chart and table.
  Reduced motion or the page-level pause: no pin, all screens stacked and fully drawn.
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

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const qty = (n: number, u: string) => `${num(n)} ${u}`;

const ease = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

// Figures derived from the showcase data.
const short = ITEMS.filter((i) => i.gudang + i.proses + i.kirim < i.min && !i.diajukan);
const stockMax = Math.max(...ITEMS.map((i) => Math.max(i.gudang + i.proses + i.kirim, i.min) / i.min));
const STATUSES = ["Diajukan", "Diproses", "Dipesan", "Dikirim"] as const;
const statusCount = STATUSES.map((st) => PRS.filter((p) => p.status === st).length);
const statusMax = Math.max(...statusCount);
const late = PRS.find((p) => p.late)!;
const priceRows = PRICES.map((p) => ({ ...p, delta: p.terakhir / p.rata - 1 }));
const priceMax = Math.max(...priceRows.map((p) => Math.max(p.rata, p.terakhir) / p.rata));
const topRise = [...priceRows].sort((a, b) => b.delta - a.delta)[0]!;
const partial = RECEIPTS.find((r) => r.diterima < r.dipesan)!;
const menuRows = MENUS.map((m) => ({ ...m, fc: m.hpp / m.jual }));
const worstMenu = [...menuRows].sort((a, b) => b.fc - a.fc)[0]!;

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


const STEPS: Step[] = [
  {
    id: "stok",
    tab: "Stok",
    question: "Bahan apa yang harus diajukan hari ini?",
    chartTitle: "Posisi stok terhadap minimum",
    read: "Tiap batang menggabungkan stok di gudang, yang sedang diproses purchasing, dan yang sedang dikirim supplier. Garis hitam adalah stok minimum tiap bahan.",
    finding: `${short.map((i) => i.nama).join(" dan ")} di bawah minimum dan belum ada yang mengajukan. Bahan lain yang kurang sudah dalam proses, jadi tidak perlu diajukan dua kali.`,
    action: `Gudang menekan "Ajukan ${short.length} bahan yang kurang". Jumlahnya terisi otomatis sampai stok kembali ke minimum.`,
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Di gudang", swatch: "bg-primary" }, { label: "Dalam proses", swatch: "bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" }, { label: "Dikirim", swatch: "bg-chart-muted" }]} />
        <div className="space-y-2.5">
          {ITEMS.map((it) => {
            const w = (v: number) => `${(v / it.min / stockMax) * 100}%`;
            const flag = !it.diajukan && it.gudang < it.min;
            return (
              <Row key={it.nama} label={it.nama} value={qty(it.gudang, it.satuan)} dim={focus && !flag}>
                <span aria-hidden data-bar className="absolute inset-0 flex origin-left overflow-hidden rounded-[3px] bg-void-3" style={{ transform: `scaleX(${Math.max(draw, 0.002)})` }}>
                  <span className={`h-full ${flag ? "bg-loss" : "bg-primary"}`} style={{ width: w(it.gudang) }} />
                  <span className="h-full bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" style={{ width: w(it.proses) }} />
                  <span className="h-full bg-chart-muted" style={{ width: w(it.kirim) }} />
                </span>
                <span aria-hidden className="absolute -inset-y-1 w-0.5 bg-fg" style={{ left: `${(1 / stockMax) * 100}%`, opacity: draw }} />
              </Row>
            );
          })}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Stok di gudang, minimum, dan status tiap bahan"
        head={["Bahan", "Di gudang", "Minimum", "Status"]}
        hi={focus ? ITEMS.findIndex((i) => i === short[0]) : null}
        hideOnPhone={[2]}
        rows={ITEMS.map((i) => [
          i.nama,
          <span key="g" className="lv-num">{qty(i.gudang, i.satuan)}</span>,
          <span key="m" className="lv-num">{qty(i.min, i.satuan)}</span>,
          i.gudang >= i.min ? "Aman" : i.diajukan ? "Sudah diajukan" : <span key="s" className="text-loss">Perlu diajukan</span>,
        ])}
      />
    ),
  },
  {
    id: "permintaan",
    tab: "Permintaan",
    question: "Permintaan mana yang menunggu purchasing?",
    chartTitle: "Permintaan berjalan per status",
    read: "Setiap permintaan pembelian bergerak dari diajukan, diproses, dipesan, sampai dikirim. Gudang dan purchasing melihat daftar yang sama, jadi tidak perlu saling tanya lewat chat.",
    finding: `${statusCount[0]} permintaan belum disentuh purchasing. ${late.nomor} (${late.bahan.toLowerCase()}) sudah lewat tanggal butuhnya.`,
    action: `Purchasing membuka ${late.nomor}, memilih supplier, dan mengisi harga. Status berubah dan gudang langsung melihatnya.`,
    chart: ({ draw, focus }) => (
      <div className="flex h-[132px] items-end gap-3 sm:h-[160px]" role="presentation">
        {STATUSES.map((st, i) => {
          const hot = i === 0;
          return (
            <div key={st} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className={`lv-num text-[12px] leading-4 transition-opacity duration-200 ${focus && hot ? "font-semibold text-loss" : "text-fg-muted"} ${draw < 0.95 ? "opacity-0" : ""}`}>{statusCount[i]}</span>
              <span className="relative w-full flex-1">
                <span
                  aria-hidden
                  className={`absolute inset-x-0 bottom-0 h-full origin-bottom rounded-t-[3px] transition-colors duration-200 ${focus ? (hot ? "bg-loss" : "bg-chart-muted") : "bg-primary"}`}
                  style={{ transform: `scaleY(${Math.max((statusCount[i]! / statusMax) * draw, 0.01)})` }}
                />
              </span>
              <span className={`lv-label ${focus && hot ? "font-semibold text-fg" : "text-fg-muted"}`}>{st}</span>
            </div>
          );
        })}
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Permintaan pembelian yang sedang berjalan"
        head={["Nomor", "Bahan", "Dibutuhkan", "Status"]}
        hi={focus ? PRS.findIndex((p) => p.late) : null}
        hideOnPhone={[2]}
        rows={PRS.map((p) => [p.nomor, p.bahan, p.late ? <span key="b" className="text-loss">{p.butuh}</span> : p.butuh, p.status])}
      />
    ),
  },
  {
    id: "harga",
    tab: "Harga beli",
    question: "Harga bahan mana yang naik?",
    chartTitle: "Harga beli terakhir dibanding rata-rata",
    read: "Batang abu adalah harga rata-rata tertimbang dari semua pembelian. Batang kedua adalah harga di pesanan terakhir. Hanya manajer dan purchasing yang melihat angka ini.",
    finding: `${topRise.nama} naik ${pct(topRise.delta, 1)} di pesanan terakhir, dari ${rp(topRise.rata)} ke ${rp(topRise.terakhir)} per ${topRise.satuan}.`,
    action: "Purchasing membandingkan harga dari supplier lain sebelum pesanan berikutnya. HPP menu yang memakai bahan ini ikut diperbarui saat barang diterima.",
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Rata-rata", swatch: "bg-chart-muted" }, { label: "Terakhir, naik", swatch: "bg-loss" }, { label: "Terakhir, tetap atau turun", swatch: "bg-primary" }]} />
        <div className="space-y-2 sm:space-y-3">
          {priceRows.map((p) => (
            <div key={p.nama} className={focus && p !== topRise ? "lv-dim" : ""}>
              <p className="mb-1 truncate text-[13px] leading-[18px] text-fg">{p.nama}</p>
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="relative h-2.5"><Bar ratio={1 / priceMax} draw={draw} className="bg-chart-muted" /></span>
                <span className="lv-num min-w-[72px] text-right text-[12px] leading-4 text-fg-muted">{rp(p.rata)}</span>
                <span className="relative h-2.5"><Bar ratio={p.terakhir / p.rata / priceMax} draw={draw} className={p.delta > 0.001 ? "bg-loss" : "bg-primary"} /></span>
                <span className="lv-num min-w-[72px] text-right text-[12px] leading-4 text-fg">{rp(p.terakhir)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Harga beli rata-rata dan terakhir per bahan"
        head={["Bahan", "Supplier", "Terakhir", "Perubahan"]}
        hi={focus ? priceRows.indexOf(topRise) : null}
        hideOnPhone={[1]}
        rows={priceRows.map((p) => [
          p.nama,
          p.supplier,
          <span key="t" className="lv-num">{rp(p.terakhir)}/{p.satuan}</span>,
          <span key="d" className={`lv-num ${p.delta > 0.001 ? "text-loss" : ""}`}>{p.delta > 0.001 ? "+" : ""}{pct(p.delta, 1)}</span>,
        ])}
      />
    ),
  },
  {
    id: "penerimaan",
    tab: "Penerimaan",
    question: "Kiriman mana yang belum lengkap?",
    chartTitle: "Jumlah dipesan dan diterima per kiriman",
    read: "Gudang mencatat jumlah yang benar-benar sampai, bukan jumlah di surat jalan. Kiriman boleh diterima sebagian; sisanya tetap tercatat dalam pengiriman.",
    finding: `${partial.bahan} di ${partial.nomor} baru diterima ${qty(partial.diterima, partial.satuan)} dari ${qty(partial.dipesan, partial.satuan)}. Sisa ${qty(partial.dipesan - partial.diterima, partial.satuan)} masih ditunggu dari ${partial.supplier.toLowerCase()}.`,
    action: "Permintaan tetap terbuka sampai sisanya diterima. Purchasing bisa menutupnya kalau supplier membatalkan sisa kiriman.",
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "Dipesan", swatch: "bg-chart-muted" }, { label: "Diterima lengkap", swatch: "bg-primary" }, { label: "Diterima sebagian", swatch: "bg-loss" }]} />
        <div className="space-y-2 sm:space-y-3">
          {RECEIPTS.map((r) => (
            <div key={r.bahan} className={focus && r !== partial ? "lv-dim" : ""}>
              <p className="mb-1 truncate text-[13px] leading-[18px] text-fg">{r.bahan} · {r.nomor}</p>
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="relative h-2.5"><Bar ratio={1} draw={draw} className="bg-chart-muted" /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg-muted">{qty(r.dipesan, r.satuan)}</span>
                <span className="relative h-2.5"><Bar ratio={r.diterima / r.dipesan} draw={draw} className={r.diterima < r.dipesan ? "bg-loss" : "bg-primary"} /></span>
                <span className="lv-num min-w-[64px] text-right text-[12px] leading-4 text-fg">{qty(r.diterima, r.satuan)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="Penerimaan barang per permintaan"
        head={["Bahan", "Permintaan", "Diterima", "Sisa"]}
        hi={focus ? RECEIPTS.indexOf(partial) : null}
        hideOnPhone={[1]}
        rows={RECEIPTS.map((r) => [
          r.bahan,
          r.nomor,
          <span key="d" className="lv-num">{qty(r.diterima, r.satuan)}</span>,
          <span key="s" className={`lv-num ${r.diterima < r.dipesan ? "text-loss" : ""}`}>{r.diterima < r.dipesan ? qty(r.dipesan - r.diterima, r.satuan) : "Lengkap"}</span>,
        ])}
      />
    ),
  },
  {
    id: "hpp",
    tab: "Resep & HPP",
    question: "Menu mana yang biaya bahannya terlalu tinggi?",
    chartTitle: "HPP dibanding harga jual per menu",
    read: `HPP dihitung dari resep dan harga beli rata-rata. Food cost adalah HPP dibagi harga jual; di atas ${pct(FOOD_COST_LIMIT)} ditandai. Resep dan HPP hanya terlihat oleh manajer.`,
    finding: `${worstMenu.nama} punya food cost ${pct(worstMenu.fc, 1)}: HPP ${rp(worstMenu.hpp)} untuk harga jual ${rp(worstMenu.jual)}. Ayam menyumbang lebih dari separuh biayanya.`,
    action: "Manajer meninjau porsi ayam atau harga jual. Setiap perubahan resep langsung mengubah HPP.",
    chart: ({ draw, focus }) => (
      <div>
        <Legend items={[{ label: "HPP", swatch: "bg-primary" }, { label: `HPP di atas ${pct(FOOD_COST_LIMIT)}`, swatch: "bg-loss" }, { label: "Sisa dari harga jual", swatch: "bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" }]} />
        <div className="space-y-2.5">
          {menuRows.map((m) => (
            <Row key={m.nama} label={m.nama} value={pct(m.fc, 1)} dim={focus && m !== worstMenu}>
              <Bar ratio={1} draw={draw} className="bg-primary-soft shadow-[inset_0_0_0_1px_var(--color-primary)]" />
              <Bar ratio={m.fc} draw={draw} className={m.fc > FOOD_COST_LIMIT ? "bg-loss" : "bg-primary"} />
            </Row>
          ))}
        </div>
      </div>
    ),
    table: ({ focus }) => (
      <Table
        caption="HPP, harga jual, dan food cost per menu"
        head={["Menu", "HPP", "Harga jual", "Food cost"]}
        hi={focus ? menuRows.indexOf(worstMenu) : null}
        hideOnPhone={[2]}
        rows={menuRows.map((m) => [
          m.nama,
          <span key="h" className="lv-num">{rp(m.hpp)}</span>,
          <span key="j" className="lv-num">{rp(m.jual)}</span>,
          <span key="f" className={`lv-num ${m.fc > FOOD_COST_LIMIT ? "text-loss" : ""}`}>{pct(m.fc, 1)}</span>,
        ])}
      />
    ),
  },
];

const N = STEPS.length;



function Panel({ step, frame, tabs, stacked = false }: { step: Step; frame: Frame; tabs?: ReactNode; stacked?: boolean }) {
  const tableTurn = !stacked && frame.t >= 0.72;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--radius-frame)] bg-void shadow-[inset_0_0_0_1px_var(--color-line-strong),0_1px_2px_rgba(11,18,32,0.06),0_12px_32px_-16px_rgba(11,18,32,0.18)]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <p className="min-w-0 truncate text-[13px] leading-[18px] text-fg-muted">
          <span className="inline-flex items-center gap-1.5 align-middle font-semibold text-fg"><LogoMark size={16} />Takar</span>
          <span className="hidden sm:inline"> · {OUTLET.name}</span>
        </p>
        <p className="lv-label shrink-0 text-fg-muted">{OUTLET.period}</p>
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
          <p className="lv-label text-fg-muted">Yang dilakukan</p>
          <p className="mt-1 text-[15px] leading-6 text-fg">{step.action}</p>
        </div>
      ) : null}
    </div>
  );
}



function Header() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
      <Reveal className="max-w-[720px]">
        <h2 id="demo-title" className="lv-h2 text-fg">Satu hari kerja di Takar.</h2>
        <p className="lv-lead mt-5 text-fg-muted">
          Lima layar yang dipakai gudang, purchasing, dan manajer setiap hari. Tiap layar menjawab satu pertanyaan, lengkap dengan rincian dan tindak lanjutnya.
        </p>
      </Reveal>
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
      <Link href="/masuk#akun-demo" className="lv-btn lv-btn-primary">Coba dengan akun demo</Link>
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
              <Link href="/masuk#akun-demo" className="lv-btn lv-btn-primary">Coba dengan akun demo</Link>
              <a href="#fitur" className="lv-btn lv-btn-ghost">Lewati demo</a>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <Panel step={step} frame={frame} tabs={tabs} />
          </div>
          <div className="flex shrink-0 items-center justify-between gap-3 lg:hidden">
            <a href="#fitur" className="lv-link flex min-h-11 items-center text-[14px]">Lewati demo</a>
            <Link href="/masuk" className="lv-link flex min-h-11 items-center text-[14px]">Coba sendiri</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
