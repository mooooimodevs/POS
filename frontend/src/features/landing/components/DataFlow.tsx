"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import type { ChipLayout, Pt } from "../lib/chipScene";
import { ChipCanvas } from "./ChipCanvas";
import { LogoMark } from "./Logo";

/*
  Hero diagram: every team writes to the same stock record in Takar, and Takar
  answers with what needs action, shown as a chat reply. The line from the
  source behind the alert turns orange.
  The chip and its cables are WebGL (ChipCanvas); the SVG lines and hub tile
  are the fallback and what shows until it is ready. Under reduced motion or
  the page pause everything rests in its final state.
*/
type Source = { id: string; name: string; icon: ReactNode; at: Pt; route: Pt[] };
type Layout = Omit<ChipLayout, "sources"> & { tilt: number; tile: number; bubble: Pt; bubbleW: number; sources: Source[] };

// Icons: 24px grid, square caps, mitred joins.

const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="h-[52%] w-[52%]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
    {children}
  </svg>
);

const ICONS = {
  gudang: (
    <I>
      <path d="M3 9.5 12 4l9 5.5V20H3z" />
      <path d="M7 20v-7h10v7M7 16.5h10" />
    </I>
  ),
  purchasing: (
    <I>
      <path d="M6 4h12v17H6z" />
      <path d="M9 3h6v3H9zM9 10.5h6M9 14h6M9 17.5h3.5" />
    </I>
  ),
  supplier: (
    <I>
      <path d="M2.5 6h11v10h-11zM13.5 9.5h4.5l3 3.5V16h-7.5" />
      <circle cx="6.5" cy="17.5" r="2" />
      <circle cx="17" cy="17.5" r="2" />
    </I>
  ),
  dapur: (
    <I>
      <path d="M4 10h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z" />
      <path d="M2 10h20M9 6.5V4M12 6.5V3.5M15 6.5V4" />
    </I>
  ),
  manajer: (
    <I>
      <path d="M4 4v16h16" />
      <path d="M8 16v-4M12 16V8M16 16v-6" />
    </I>
  ),
};



const DESKTOP: Layout = {
  w: 1200,
  h: 580,
  tilt: 0,
  tile: 68,
  hub: [600, 345],
  chip: 230,
  strands: 3,
  strandGap: 14,
  cable: 3.6,
  closeup: { look: [-0.5, 0.04, 0.06], azim: -38 },
  apart: { gap: 1.15, span: 2.3, pan: 0, labels: "both" },
  bubble: [600, 222],
  bubbleW: 360,
  sources: [
    { id: "gudang", name: "gudang", icon: ICONS.gudang, at: [160, 130], route: [[160, 130], [350, 130], [350, 313], [600, 313]] },
    { id: "dapur", name: "dapur dan resep", icon: ICONS.dapur, at: [160, 470], route: [[160, 470], [350, 470], [350, 377], [600, 377]] },
    { id: "manajer", name: "manajer", icon: ICONS.manajer, at: [600, 536], route: [[600, 536], [600, 345]] },
    { id: "purchasing", name: "purchasing", icon: ICONS.purchasing, at: [1040, 130], route: [[1040, 130], [850, 130], [850, 313], [600, 313]] },
    { id: "supplier", name: "supplier", icon: ICONS.supplier, at: [1040, 470], route: [[1040, 470], [850, 470], [850, 377], [600, 377]] },
  ],
};

// Phone: every team sits below the chip and gets its own lane into it.
const xs = [44, 112, 180, 248, 316];
const lanes = [144, 162, 180, 198, 216];
const turns = [332, 356, 0, 356, 332];
const PHONE: Layout = {
  w: 360,
  h: 480,
  tilt: 0,
  tile: 46,
  hub: [180, 245],
  chip: 112,
  strands: 2,
  strandGap: 7,
  cable: 2,
  closeup: { look: [-0.06, 0.04, 0.5], azim: 34 },
  apart: { gap: 1.9, span: 2.75, pan: 0.2, labels: "right" },
  bubble: [180, 178],
  bubbleW: 270,
  sources: (["gudang", "dapur", "manajer", "purchasing", "supplier"] as const).map((id, i) => {
    const [x, lane, turn] = [xs[i]!, lanes[i]!, turns[i]!];
    return {
      id,
      name: id,
      icon: ICONS[id],
      at: [x, 430] as Pt,
      route: x === lane ? [[x, 430], [x, 245]] : [[x, 430], [x, turn], [lane, turn], [lane, 245]],
    };
  }),
};

/** Straight segments joined by small quadratic corners. */
function route(points: Pt[], r = 10) {
  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]!;
    const next = points[i + 1];
    if (!next) {
      d += ` L ${x} ${y}`;
      break;
    }
    const [px, py] = points[i - 1]!;
    const inLen = Math.hypot(x - px, y - py);
    const outLen = Math.hypot(next[0] - x, next[1] - y);
    const k = Math.min(r, inLen / 2, outLen / 2);
    const ax = x - ((x - px) / inLen) * k;
    const ay = y - ((y - py) / inLen) * k;
    const bx = x + ((next[0] - x) / outLen) * k;
    const by = y + ((next[1] - y) / outLen) * k;
    d += ` L ${ax} ${ay} Q ${x} ${y} ${bx} ${by}`;
  }
  return d;
}

const SOURCE_NAME: Record<string, string> = { gudang: "stok gudang", dapur: "dapur dan resep", manajer: "manajer", purchasing: "purchasing", supplier: "supplier" };

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

const THREAT = "gudang";
const REPLY = {
  lead: "Cabai merah keriting tinggal 900 gram, di bawah minimum 3 kg.",
  action: "Gudang sudah mengajukan 3 kg; purchasing memesan ke supplier hari ini.",
};

function Bubble({ l }: { l: Layout }) {
  const style = { left: pct(l.bubble[0], l.w), top: pct(l.bubble[1], l.h), width: l.bubbleW, "--tilt": `${-l.tilt}deg` } as CSSProperties;
  return (
    <div className="lv-flow-bubble absolute" style={style}>
      <div className="rounded-[10px] bg-void p-3 text-left shadow-[inset_0_0_0_1px_var(--color-line-strong),0_12px_28px_-12px_rgba(11,18,32,0.28)] sm:p-4">
        <div className="flex items-center gap-2">
          <LogoMark size={20} />
          <span className="text-[13px] leading-4 font-semibold text-fg">Takar</span>
        </div>
        <div className="relative mt-2">
          <span className="lv-flow-typing absolute top-1 left-0 flex gap-1">
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
          </span>
          <div className="lv-flow-msg">
            <p className="text-[13px] leading-[19px] text-fg sm:text-[14px] sm:leading-5">
              {REPLY.lead} <span className="text-fg-muted">{REPLY.action}</span>
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-[12px] leading-4 font-medium text-loss">
              <span aria-hidden="true" className="h-2 w-2 bg-loss" />
              Sumber: {SOURCE_NAME[THREAT]}
            </p>
          </div>
        </div>
      </div>
      {/* Tail pointing down at the Takar tile. */}
      <span aria-hidden="true" className="mx-auto block h-3 w-px bg-[color:var(--color-line-strong)]" />
    </div>
  );
}

function Plane({ l, className }: { l: Layout; className: string }) {
  const [ready, setReady] = useState(false);
  const at = ([x, y]: Pt): CSSProperties => ({ left: pct(x, l.w), top: pct(y, l.h) });
  const size = { width: l.tile, height: l.tile };
  return (
    <div className={`[perspective:1500px] ${className}`}>
      <div
        data-chip={ready ? "ready" : undefined}
        className="lv-flow relative mx-auto [transform-style:preserve-3d]"
        style={{ aspectRatio: `${l.w} / ${l.h}`, transform: `rotateX(${l.tilt}deg)`, transformOrigin: "50% 100%" }}
      >
        {/* The board. Dark so the light in the cables reads. */}
        <div className="absolute -inset-x-[3%] -inset-y-[6%] rounded-[12px] bg-ink" />
        <ChipCanvas layout={l} threat={THREAT} onReady={setReady} />

        <svg viewBox={`0 0 ${l.w} ${l.h}`} className="lv-flow-lines absolute inset-0 h-full w-full overflow-visible" fill="none">
          {l.sources.map((s) => (
            <path key={`base-${s.id}`} d={route(s.route)} className="stroke-[color:var(--color-chart-muted)] opacity-70" strokeWidth={2} strokeLinejoin="miter" />
          ))}
          {l.sources.map((s, i) => (
            <path key={`pulse-${s.id}`} d={route(s.route)} pathLength={1} className="lv-flow-pulse" strokeWidth={4} strokeLinecap="square" style={{ "--d": `${i * 0.1}s` } as CSSProperties} />
          ))}
          {l.sources
            .filter((s) => s.id === THREAT)
            .map((s) => (
              <path key={`threat-${s.id}`} d={route([...s.route].reverse())} pathLength={1} className="lv-flow-threat" strokeWidth={4} strokeLinecap="square" strokeLinejoin="miter" />
            ))}
        </svg>

        {/* Everything on top of the board clears out as the camera moves in. */}
        <div className="lv-chip-ui absolute inset-0">
          {l.sources.map((s) => (
            <span key={s.id} className={`lv-flow-tile absolute grid place-items-center rounded-[6px] text-fg ${s.id === THREAT ? "lv-flow-tile-threat" : ""}`} style={{ ...at(s.at), ...size }}>
              {s.icon}
              {s.id === THREAT ? <span className="lv-flow-alert absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-[4px] bg-loss text-[12px] leading-none font-bold text-white">!</span> : null}
            </span>
          ))}

          <span className="lv-flow-tile lv-flow-hub absolute grid place-items-center rounded-[8px]" style={{ ...at(l.hub), width: l.tile * 1.25, height: l.tile * 1.25 }}>
            <LogoMark size={Math.round(l.tile * 0.75)} />
          </span>

          <Bubble l={l} />
        </div>
      </div>
    </div>
  );
}

/** Status card floating beside the diagram: slides in once, then drifts slowly. Desktop only. */
function FloatCard({ label, value, progress, delay, className }: { label: string; value: string; progress?: number; delay: number; className: string }) {
  return (
    <div className={`lv-float absolute z-10 hidden w-[230px] rounded-[12px] bg-void/95 px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-line-strong),0_14px_32px_-16px_rgba(11,18,32,0.3)] lg:block ${className}`} style={{ "--d": `${delay}s` } as CSSProperties}>
      <p className="lv-label text-fg-muted">{label}</p>
      <p className="mt-0.5 text-[14px] leading-5 font-semibold text-fg">{value}</p>
      {progress !== undefined ? (
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-void-3">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
        </span>
      ) : null}
    </div>
  );
}

export function DataFlow({ className = "" }: { className?: string }) {
  return (
    <div className={`mx-auto max-w-[1240px] px-4 sm:px-6 ${className}`}>
      <p className="sr-only">
        Diagram: {DESKTOP.sources.map((s) => s.name).join(", ")} mencatat ke Takar. Takar lalu memberi tahu seperti pesan chat: {REPLY.lead} {REPLY.action} Jalur dari {SOURCE_NAME[THREAT]} ditandai oranye sebagai asal peringatannya.
      </p>
      <div aria-hidden="true" className="relative mx-auto max-w-[980px]">
        <Plane l={DESKTOP} className="hidden md:block" />
        <div className="lv-chip-ui absolute inset-0">
          <FloatCard className="top-[47%] -left-[9%]" delay={0.5} label="PR-00008 · Gudang" value="Cabai 3 kg diajukan" />
          <FloatCard className="top-[47%] -right-[9%]" delay={0.9} label="Purchasing" value="Pesanan ke supplier dikirim" />
          <FloatCard className="right-[17%] -bottom-[5%]" delay={1.3} label="Penerimaan" value="Beras 30 dari 50 kg" progress={0.6} />
        </div>
        <Plane l={PHONE} className="mx-auto max-w-[400px] md:hidden" />
      </div>
    </div>
  );
}
